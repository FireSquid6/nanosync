#define _GNU_SOURCE
#include <pthread.h>
#include <poll.h>
#include <stdint.h>
#include <string.h>
#include <curl/curl.h>
#include <curl/mprintf.h>
#include <openssl/evp.h>
#include "cancellation.h"

struct response {
    uint64_t written;
    int32_t status;
    int32_t json;
};

struct sink {
    uint8_t *output;
    size_t capacity;
    size_t written;
    int overflow;
};

static pthread_once_t once = PTHREAD_ONCE_INIT;
static CURLcode init_status;
static _Thread_local int cancel_fd = -1;
static _Thread_local int peer_fd = -1;
void nanosync_http_peer_fd(int32_t fd) { peer_fd = fd; }

void nanosync_http_cancel_fd(int32_t fd) { cancel_fd = fd; }

void nanosync_http_capture_cancellation(struct nanosync_http_cancellation_context *out) {
    out->cancel_fd = cancel_fd;
    out->peer_fd = peer_fd;
}

void nanosync_http_restore_cancellation(const struct nanosync_http_cancellation_context *context) {
    cancel_fd = context->cancel_fd;
    peer_fd = context->peer_fd;
}

static int cancelled(void *context, curl_off_t total_in, curl_off_t in,
                     curl_off_t total_out, curl_off_t out) {
    (void)context;
    (void)total_in;
    (void)in;
    (void)total_out;
    (void)out;
    struct pollfd events[2] = {
        { .fd = cancel_fd, .events = POLLIN },
        { .fd = peer_fd, .events = POLLRDHUP },
    };
    return poll(events, 2, 0) > 0 && (events[0].revents != 0 || events[1].revents != 0);
}

static void init_curl(void) { init_status = curl_global_init(CURL_GLOBAL_DEFAULT); }

static size_t receive(char *bytes, size_t size, size_t count, void *context) {
    struct sink *sink = context;
    if (size && count > (sink->capacity - sink->written) / size) {
        sink->overflow = 1;
        return 0;
    }
    size_t n = size * count;
    if (n) memcpy(sink->output + sink->written, bytes, n);
    sink->written += n;
    return n;
}

static int absent(CURLU *url, CURLUPart part, CURLUcode missing) {
    char *value = NULL;
    CURLUcode code = curl_url_get(url, part, &value, 0);
    curl_free(value);
    return code == missing;
}

static int permitted_url(CURLU *parsed, const char *url) {
    CURLUcode code = curl_url_set(parsed, CURLUPART_URL, url, CURLU_DISALLOW_USER);
    if (code != CURLUE_OK) return 0;
    char *scheme = NULL;
    code = curl_url_get(parsed, CURLUPART_SCHEME, &scheme, 0);
    int http = code == CURLUE_OK && (strcmp(scheme, "https") == 0 || strcmp(scheme, "http") == 0);
    curl_free(scheme);
    return http && absent(parsed, CURLUPART_QUERY, CURLUE_NO_QUERY) &&
        absent(parsed, CURLUPART_FRAGMENT, CURLUE_NO_FRAGMENT);
}

int32_t nanosync_http_valid_base(const char *url) {
    CURLU *parsed = curl_url();
    if (!parsed) return 0;
    char *host = NULL;
    int valid = permitted_url(parsed, url) &&
        curl_url_get(parsed, CURLUPART_HOST, &host, 0) == CURLUE_OK;
    if (valid && strncmp(url, "http://", 7) == 0) {
        valid = strcmp(host, "localhost") == 0 ||
            strcmp(host, "127.0.0.1") == 0 || strcmp(host, "[::1]") == 0;
    }
    curl_free(host);
    curl_url_cleanup(parsed);
    return valid;
}

int32_t nanosync_http_canonical_base(const char *input, uint8_t *out, size_t capacity) {
    char *address = NULL;
    int explicit_scheme = strncmp(input, "http://", 7) == 0 || strncmp(input, "https://", 8) == 0;
    if (!explicit_scheme && strstr(input, "://")) return -1;
    address = curl_maprintf("%s%s", explicit_scheme ? "" : "https://", input);
    CURLU *parsed = curl_url();
    char *host = NULL, *canonical = NULL;
    int32_t result = -1;
    if (!address || !parsed || !permitted_url(parsed, address) ||
        curl_url_get(parsed, CURLUPART_HOST, &host, 0) != CURLUE_OK) goto done;
    for (char *letter = host; *letter; letter++) {
        if (*letter >= 'A' && *letter <= 'Z') *letter += 'a' - 'A';
    }
    if (curl_url_set(parsed, CURLUPART_HOST, host, 0) != CURLUE_OK) goto done;
    int loopback = strcmp(host, "localhost") == 0 ||
        strcmp(host, "127.0.0.1") == 0 || strcmp(host, "[::1]") == 0;
    // Bare loopback authorities, but not paths, default to HTTP like the legacy CLI.
    if (!explicit_scheme && loopback && !strchr(input, '/')) {
        if (curl_url_set(parsed, CURLUPART_SCHEME, "http", 0) != CURLUE_OK) goto done;
    }
    if (curl_url_get(parsed, CURLUPART_URL, &canonical, CURLU_NO_DEFAULT_PORT) != CURLUE_OK ||
        !nanosync_http_valid_base(canonical)) goto done;
    size_t length = strlen(canonical);
    if (length && canonical[length - 1] == '/') length--;
    if (!length || length > capacity || length > INT32_MAX) goto done;
    memcpy(out, canonical, length);
    result = (int32_t)length;
 done:
    curl_free(canonical);
    curl_free(host);
    curl_free(address);
    if (parsed) curl_url_cleanup(parsed);
    return result;
}

static int is_json(const char *type) {
    static const char mime[] = "application/json";
    if (!type || !curl_strnequal(type, mime, sizeof mime - 1)) return 0;
    type += sizeof mime - 1;
    while (*type == ' ' || *type == '\t') type++;
    return *type == '\0' || *type == ';';
}

static int append_header(struct curl_slist **headers, const char *value) {
    if (!*value) return 1;
    struct curl_slist *next = curl_slist_append(*headers, value);
    if (!next) return 0;
    *headers = next;
    return 1;
}

static int header_matches(CURL *curl, const char *name, const char *expected, int optional) {
    struct curl_header *header = NULL;
    CURLHcode code = curl_easy_header(curl, name, 0, CURLH_HEADER, -1, &header);
    if (code == CURLHE_MISSING) return optional;
    return code == CURLHE_OK && header->amount == 1 && strcmp(header->value, expected) == 0;
}

static int object_headers(CURL *curl, const char *kind, const char *checksum, size_t size) {
    char *length = curl_maprintf("%zu", size);
    if (!length) return 0;
    int ok = header_matches(curl, "Content-Length", length, 1) &&
        header_matches(curl, "Content-Type", "application/octet-stream", 0) &&
        header_matches(curl, "X-Nanosync-Protocol-Version", "1", 0) &&
        header_matches(curl, "X-Nanosync-Object-Format-Version", "1", 0) &&
        header_matches(curl, "X-Nanosync-Object-Type", kind, 0) &&
        header_matches(curl, "X-Nanosync-Ciphertext-Sha256", checksum, 0);
    curl_free(length);
    return ok;
}

static int checksum_matches(const uint8_t *body, size_t length, const char *checksum) {
    static const char digits[] = "0123456789abcdef";
    uint8_t digest[32];
    size_t written = 0;
    if (strlen(checksum) != sizeof digest * 2 ||
        EVP_Q_digest(NULL, "SHA256", NULL, body, length, digest, &written) != 1 ||
        written != sizeof digest) return 0;
    for (size_t index = 0; index < sizeof digest; index++) {
        if (checksum[index * 2] != digits[digest[index] >> 4] ||
            checksum[index * 2 + 1] != digits[digest[index] & 15]) return 0;
    }
    return 1;
}

int32_t nanosync_http_request(const char *url, const char *authorization, const char *vault,
                              uint32_t timeout_ms, const uint8_t *body, size_t length,
                              const char *kind, const char *checksum, uint64_t expected_size,
                              const char *idempotency,
                              uint8_t *out, size_t capacity, struct response *response) {
    if (cancelled(NULL, 0, 0, 0, 0)) return CURLE_ABORTED_BY_CALLBACK;
    if (*idempotency && !checksum_matches(body, length, checksum)) return -2;
    if (pthread_once(&once, init_curl) || init_status != CURLE_OK) return -1;
    CURLU *parsed = curl_url();
    if (!parsed) return -1;
    if (!permitted_url(parsed, url)) {
        curl_url_cleanup(parsed);
        return -2;
    }
    CURL *curl = curl_easy_init();
    if (!curl) {
        curl_url_cleanup(parsed);
        return -1;
    }
    struct sink sink = { .output = out, .capacity = capacity };
    struct curl_slist *headers = NULL;
    int valid = append_header(&headers, authorization) && append_header(&headers, vault);
    char *checksum_header = NULL;
    if (valid && *idempotency) {
        checksum_header = curl_maprintf("X-Nanosync-Ciphertext-Sha256: %s", checksum);
        valid = checksum_header && append_header(&headers, checksum_header) &&
            append_header(&headers, idempotency) &&
            append_header(&headers, "X-Nanosync-Protocol-Version: 1") &&
            append_header(&headers, "X-Nanosync-Object-Format-Version: 1") &&
            curl_easy_setopt(curl, CURLOPT_CUSTOMREQUEST, "PUT") == CURLE_OK;
    }
    if (valid && length) {
        const char *content_header = "Content-Type: application/json";
        if (*idempotency) content_header = "Content-Type: application/octet-stream";
        valid = append_header(&headers, content_header) && append_header(&headers, "Expect:");
        if (valid) valid = curl_easy_setopt(curl, CURLOPT_POSTFIELDS, body) == CURLE_OK;
        if (valid) {
            CURLcode sized = curl_easy_setopt(curl, CURLOPT_POSTFIELDSIZE_LARGE, (curl_off_t)length);
            valid = sized == CURLE_OK;
        }
    }
    CURLcode result = CURLE_FAILED_INIT;
    if (valid && curl_easy_setopt(curl, CURLOPT_CURLU, parsed) == CURLE_OK &&
        curl_easy_setopt(curl, CURLOPT_PROTOCOLS_STR, "http,https") == CURLE_OK &&
        curl_easy_setopt(curl, CURLOPT_HTTPHEADER, headers) == CURLE_OK &&
        curl_easy_setopt(curl, CURLOPT_TIMEOUT_MS, (long)timeout_ms) == CURLE_OK &&
        curl_easy_setopt(curl, CURLOPT_NOSIGNAL, 1L) == CURLE_OK &&
        curl_easy_setopt(curl, CURLOPT_NOPROGRESS, cancel_fd < 0 && peer_fd < 0 ? 1L : 0L) == CURLE_OK &&
        curl_easy_setopt(curl, CURLOPT_XFERINFOFUNCTION, cancelled) == CURLE_OK &&
        curl_easy_setopt(curl, CURLOPT_FOLLOWLOCATION, 0L) == CURLE_OK &&
        curl_easy_setopt(curl, CURLOPT_SSL_VERIFYPEER, 1L) == CURLE_OK &&
        curl_easy_setopt(curl, CURLOPT_SSL_VERIFYHOST, 2L) == CURLE_OK &&
        curl_easy_setopt(curl, CURLOPT_WRITEFUNCTION, receive) == CURLE_OK &&
        curl_easy_setopt(curl, CURLOPT_WRITEDATA, &sink) == CURLE_OK) {
        result = curl_easy_perform(curl);
    }
    long status = 0;
    char *type = NULL;
    if (result == CURLE_OK) result = curl_easy_getinfo(curl, CURLINFO_RESPONSE_CODE, &status);
    if (result == CURLE_OK) result = curl_easy_getinfo(curl, CURLINFO_CONTENT_TYPE, &type);
    if (result == CURLE_OK) {
        response->written = sink.written;
        response->status = (int32_t)status;
        response->json = is_json(type);
    }
    int mismatch = result == CURLE_OK && status == 200 && *kind &&
        (sink.written != expected_size || !object_headers(curl, kind, checksum, expected_size));
    curl_easy_cleanup(curl);
    curl_slist_free_all(headers);
    curl_free(checksum_header);
    curl_url_cleanup(parsed);
    if (mismatch) return -4;
    if (sink.overflow) return -3;
    return (int32_t)result;
}
