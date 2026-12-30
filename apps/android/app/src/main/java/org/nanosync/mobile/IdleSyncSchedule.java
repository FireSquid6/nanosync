package org.nanosync.mobile;

import org.json.JSONObject;

final class IdleSyncSchedule {
    private static final long FIRST_POLL_MS = 5_000;
    private static final long FULL_SCAN_MS = 20_000;
    private final String revision;
    private final long sequence;
    private final long scanAt;
    private long pollAt;
    private long interval = FIRST_POLL_MS;

    IdleSyncSchedule(String revision, long sequence, long now) {
        this.revision = revision;
        this.sequence = sequence;
        scanAt = now + FULL_SCAN_MS;
        pollAt = now + interval;
    }

    boolean scanDue(long now) { return now >= scanAt; }
    boolean pollDue(long now) { return now >= pollAt; }

    boolean acceptHead(JSONObject head, long now) {
        if (scanDue(now) || head == null || head.length() != 4 || !"head".equals(head.opt("status"))
                || !revision.equals(head.opt("revisionId"))
                || !numberEquals(head.opt("protocolVersion"), 1)
                || !numberEquals(head.opt("sequence"), sequence)) return false;
        interval = Math.min(FULL_SCAN_MS, interval * 2);
        pollAt = now + interval;
        return true;
    }

    private static boolean numberEquals(Object value, long expected) {
        return value instanceof Number && ((Number) value).doubleValue() == expected;
    }
}
