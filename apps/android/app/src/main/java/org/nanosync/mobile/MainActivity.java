package org.nanosync.mobile;

import static com.google.android.material.R.style.TextAppearance_Material3_BodyLarge;
import static com.google.android.material.R.style.TextAppearance_Material3_BodyMedium;
import static com.google.android.material.R.style.TextAppearance_Material3_TitleLarge;
import static com.google.android.material.R.style.TextAppearance_Material3_TitleMedium;
import static org.nanosync.mobile.AppStore.findVault;

import android.content.Intent;
import android.net.ConnectivityManager;
import android.net.NetworkCapabilities;
import android.net.Uri;
import android.os.Bundle;
import android.provider.DocumentsContract;
import android.text.InputType;
import android.view.MenuItem;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.RadioGroup;
import android.widget.ScrollView;
import android.widget.TextView;

import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import androidx.appcompat.app.AlertDialog;
import androidx.appcompat.app.AppCompatActivity;

import com.google.android.material.R.attr;
import com.google.android.material.appbar.MaterialToolbar;
import com.google.android.material.button.MaterialButton;
import com.google.android.material.checkbox.MaterialCheckBox;
import com.google.android.material.color.DynamicColors;
import com.google.android.material.color.MaterialColors;
import com.google.android.material.dialog.MaterialAlertDialogBuilder;
import com.google.android.material.divider.MaterialDivider;
import com.google.android.material.materialswitch.MaterialSwitch;
import com.google.android.material.progressindicator.LinearProgressIndicator;
import com.google.android.material.radiobutton.MaterialRadioButton;
import com.google.android.material.textfield.TextInputEditText;
import com.google.android.material.textfield.TextInputLayout;
import com.google.android.material.textview.MaterialTextView;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.File;
import java.net.URI;
import java.text.DateFormat;
import java.util.Date;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.function.Consumer;

/** SyncCoordinator owns networking, root validation and runtime work. */
public final class MainActivity extends AppCompatActivity {
    private static final int PICK_FOLDER = 41;
    private static final int NOTIFICATIONS = 42;
    private String pendingBackground;
    private boolean pendingBackgroundGranted;
    private final ExecutorService storage = Executors.newSingleThreadExecutor();
    private final Set<String> expanded = new HashSet<>();
    private AppStore store;
    private SyncCoordinator actions;
    private MaterialToolbar toolbar;
    private MenuItem settingsAction;
    private LinearLayout content;
    private ScrollView scroll;
    private final OnBackPressedCallback detailBack = new OnBackPressedCallback(false) {
        @Override public void handleOnBackPressed() { navigateUp(); }
    };
    private String detailId;
    private Consumer<String> folderResult;
    private boolean onboardingVisible;

    @Override public void onCreate(Bundle state) {
        DynamicColors.applyToActivityIfAvailable(this);
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        EdgeToEdge.enable(this);
        getOnBackPressedDispatcher().addCallback(this, detailBack);
        if (state != null) {
            detailId = state.getString("detailId");
            pendingBackground = state.getString("pendingBackground");
            pendingBackgroundGranted = state.getBoolean("pendingBackgroundGranted");
            String[] open = state.getStringArray("expanded");
            if (open != null) java.util.Collections.addAll(expanded, open);
        }
        if (state == null) readWidgetIntent(getIntent());
        setContentView(R.layout.dashboard);
        findViewById(R.id.dashboard).setOnApplyWindowInsetsListener((view, insets) -> {
            var bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
            view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
            return insets;
        });
        toolbar = findViewById(R.id.toolbar);
        toolbar.setTitle(R.string.app_name);
        settingsAction = toolbar.getMenu().add(R.string.settings).setIcon(R.drawable.ic_settings);
        settingsAction.setShowAsAction(MenuItem.SHOW_AS_ACTION_ALWAYS);
        settingsAction.setVisible(false);
        settingsAction.setOnMenuItemClickListener(item -> { settings(); return true; });
        scroll = findViewById(R.id.dashboard_scroll);
        content = findViewById(R.id.dashboard_content);
        text(content, "Opening secure settings…", TextAppearance_Material3_TitleLarge);
        storage.execute(() -> {
            try {
                AppStore loaded = AppStore.get(getApplicationContext());
                runOnUiThread(() -> {
                    if (isDestroyed()) return;
                    store = loaded;
                    actions = new SyncCoordinator(this, store, this::refresh);
                    if (pendingBackgroundGranted && pendingBackground != null) {
                        String id = pendingBackground;
                        pendingBackground = null;
                        pendingBackgroundGranted = false;
                        enableBackground(id);
                    }
                    refresh();
                    command(() -> actions.settingsChanged());
                    onboarding();
                });
            } catch (RuntimeException e) {
                runOnUiThread(() -> {
                    if (isDestroyed()) return;
                    content.removeAllViews();
                    text(content, "Secure settings unavailable", TextAppearance_Material3_TitleLarge);
                    text(content, "Nanosync could not open its encrypted settings. Unlock your device and reopen the app. If this persists, keep your recovery keys safe before reinstalling or clearing app data.", TextAppearance_Material3_BodyLarge);
                });
            }
        });
    }

    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        readWidgetIntent(intent);
        scroll.scrollTo(0, 0);
        refresh();
    }

    private void readWidgetIntent(Intent intent) {
        if (PinnedVaultWidget.OPEN_VAULT.equals(intent.getAction())) {
            detailId = intent.getStringExtra(PinnedVaultWidget.PINNED_ID);
        }
    }

    @Override protected void onResume() {
        super.onResume();
        if (actions != null) {
            refresh();
            command(() -> actions.settingsChanged());
            onboarding();
        }
    }

    @Override protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        out.putString("detailId", detailId);
        out.putString("pendingBackground", pendingBackground);
        out.putBoolean("pendingBackgroundGranted", pendingBackgroundGranted);
        out.putStringArray("expanded", expanded.toArray(new String[0]));
    }

    @Override protected void onDestroy() {
        folderResult = null;
        storage.shutdown();
        super.onDestroy();
    }

    private void navigateUp() {
        detailId = null;
        scroll.scrollTo(0, 0);
        refresh();
    }

    /** Safe for coordinator callbacks from any thread. Does not recreate open dialogs. */
    public void refresh() {
        runOnUiThread(() -> {
            if (store == null || isDestroyed()) return;
            int y = scroll.getScrollY();
            JSONObject config = store.snapshot();
            content.removeAllViews();
            JSONObject vault = findVault(config, detailId);
            boolean showingVault = vault != null;
            if (!showingVault) detailId = null;
            toolbar.setTitle(showingVault ? label(vault, "name", "Vault") : getString(R.string.app_name));
            toolbar.setNavigationIcon(showingVault ? getDrawable(R.drawable.ic_arrow_back) : null);
            toolbar.setNavigationContentDescription(R.string.all_servers);
            toolbar.setNavigationOnClickListener(v -> navigateUp());
            settingsAction.setVisible(!showingVault);
            detailBack.setEnabled(showingVault);
            if (showingVault) showVault(config, vault);
            else showHome(config);
            scroll.post(() -> scroll.scrollTo(0, y));
        });
    }

    private void showHome(JSONObject config) {
        String globalError = value(config, "error", "");
        if (!globalError.isEmpty()) error(content, "Action error: " + globalError + "\nResolve the issue above and retry the action.");
        JSONArray servers = config.optJSONArray("servers");
        if (servers.length() == 0) text(content, "Add a server to connect an existing remote vault to a folder on this device.", TextAppearance_Material3_BodyLarge);
        button(content, "Add new server", attr.materialButtonStyle, this::addServer);
        for (int i = 0; i < servers.length(); i++) {
            JSONObject server = servers.optJSONObject(i);
            divider(content);
            String id = server.optString("id");
            boolean open = expanded.contains(id);
            MaterialButton serverButton = button(content, label(server, "alias", "Server") + " · " + server.optString("enrollmentStatus"), () -> {
                if (!expanded.add(id)) expanded.remove(id);
                refresh();
            });
            serverButton.setIconResource(open ? R.drawable.ic_expand_less : R.drawable.ic_expand_more);
            serverButton.setStateDescription(getString(open ? R.string.server_expanded : R.string.server_collapsed));
            if (!open) continue;
            text(content, server.optString("baseUrl"), TextAppearance_Material3_BodyMedium);
            text(content, "Device: " + server.optString("deviceId") + "\nFingerprint: " + server.optString("fingerprint"), TextAppearance_Material3_BodyMedium);
            if (!"approved".equals(server.optString("enrollmentStatus"))) {
                try { text(content, "Verification code: " + SyncCoordinator.enrollmentVerificationCode(server.getString("deviceId"), server.getString("fingerprint"))
                        + "\nCompare this exact code with the server owner before approval.", TextAppearance_Material3_BodyMedium); }
                catch (Exception ignored) { /* Older/incomplete records can still be removed and enrolled again. */ }
            }
            String error = server.optString("error", "");
            if (!error.isEmpty()) error(content, "Server error: " + error + "\nCheck the server address, connectivity and approval, then retry.");
            button(content, "Resume / check device approval", () -> serverCommand(id, () -> actions.resumeEnrollment(id)));
            button(content, "Connect existing vault", () -> listVaults(id));
            JSONArray vaults = server.optJSONArray("vaults");
            for (int j = 0; j < vaults.length(); j++) {
                JSONObject vault = vaults.optJSONObject(j);
                button(content, label(vault, "name", "Vault") + " · " + vault.optString("status")
                        + (vault.optBoolean("running") ? "\n" + vault.optString("progress") : ""), () -> {
                    detailId = vault.optString("id");
                    scroll.scrollTo(0, 0);
                    refresh();
                });
                showSyncProgress(vault);
            }
            button(content, "Remove server…", () -> confirm("Remove server?", "Disconnect all vaults on this server and remove its saved credentials. Local folders and their files are left intact.", () -> command(() -> actions.removeServer(id))));
        }
    }

    private void showVault(JSONObject config, JSONObject vault) {
        String id = vault.optString("id");
        text(content, "Folder: " + vault.optString("rootPath") + "\nState: " + vault.optString("status")
                + "\nLast success: " + lastSuccess(vault)
                + "\nPending uploads: " + vault.optInt("pendingUploads")
                + " · downloads: " + vault.optInt("pendingDownloads")
                + "\nProgress: " + value(vault, "progress", "Not reported"), TextAppearance_Material3_BodyLarge);
        showSyncProgress(vault);
        String error = value(vault, "error", "");
        if (!error.isEmpty()) error(content, "Error: " + error + "\nCheck network access, folder permissions and device approval, then try Sync now.");
        divider(content);
        JSONArray conflicts = vault.optJSONArray("conflicts");
        heading("Conflicts");
        if (conflicts == null || conflicts.length() == 0) text(content, "None reported", TextAppearance_Material3_BodyLarge);
        else for (int i = 0; i < conflicts.length(); i++) {
            Object conflict = conflicts.opt(i);
            text(content, String.valueOf(conflict), TextAppearance_Material3_BodyMedium);
        }
        boolean pinned = id.equals(config.optString(PinnedVaultWidget.PINNED_ID));
        button(content, pinned ? "Unpin from widget" : "Pin to widget", () -> mutate(latest -> {
            if (pinned) {
                if (id.equals(latest.optString(PinnedVaultWidget.PINNED_ID))) latest.remove(PinnedVaultWidget.PINNED_ID);
            } else if (findVault(latest, id) != null) {
                put(latest, PinnedVaultWidget.PINNED_ID, id);
            }
        }));
        toggle("Paused (automatic sync)", vault.optBoolean("paused"), checked -> editVault(id, v -> put(v, "paused", checked)));
        toggle("Background sync (opt in for this vault)", vault.optBoolean("background"), checked -> backgroundChanged(id, checked));
        text(content, "Background sync can continue the initial download while the app is closed. Android shows an ongoing notification while running; notification permission may be requested.", TextAppearance_Material3_BodyMedium);
        divider(content);
        mobilePolicy(config, vault);
        button(content, "Sync now", attr.materialButtonStyle, () -> syncNow(id));
        text(content, "Sync now does not change paused, background or mobile data preferences.", TextAppearance_Material3_BodyMedium);
        button(content, "Disconnect vault…", () -> confirm("Disconnect vault?", "Remove this connection and its saved recovery key. The local folder and all its files are left intact.", () -> command(() -> actions.disconnectVault(id))));
    }

    private void mobilePolicy(JSONObject config, JSONObject vault) {
        heading("Mobile data policy");
        RadioGroup choices = new RadioGroup(this);
        String inherited = config.optBoolean("defaultMobile") ? "allowed" : "Wi-Fi only";
        String saved = vault.optString("mobilePolicy");
        if (!saved.equals("allow") && !saved.equals("wifi")) saved = "default";
        addPolicy(choices, "Inherit global (" + inherited + ")", "default", saved);
        addPolicy(choices, "Allow mobile data", "allow", saved);
        addPolicy(choices, "Wi-Fi only", "wifi", saved);
        content.addView(choices);
        choices.setOnCheckedChangeListener((group, selected) -> {
            View choice = group.findViewById(selected);
            if (choice != null) editVault(vault.optString("id"), item -> put(item, "mobilePolicy", choice.getTag()));
        });
    }

    private void addPolicy(RadioGroup group, String label, String value, String saved) {
        MaterialRadioButton choice = new MaterialRadioButton(this);
        choice.setId(View.generateViewId());
        choice.setTag(value);
        choice.setText(label);
        choice.setMinHeight(dp(48));
        group.addView(choice, new RadioGroup.LayoutParams(-1, -2));
        if (value.equals(saved)) group.check(choice.getId());
    }

    private void syncNow(String id) {
        if (!ensureStorageAccess()) return;
        JSONObject config = store.snapshot();
        JSONObject vault = findVault(config, id);
        if (vault == null) return;
        String policy = vault.optString("mobilePolicy", "default");
        boolean allowed = policy.equals("allow") || (policy.equals("default") && config.optBoolean("defaultMobile"));
        ConnectivityManager connectivity = (ConnectivityManager) getSystemService(CONNECTIVITY_SERVICE);
        NetworkCapabilities capabilities = connectivity.getNetworkCapabilities(connectivity.getActiveNetwork());
        boolean wifi = NetworkPolicy.isWifi(capabilities);
        if (!allowed && !wifi) {
            confirm("Use mobile data once?", "This vault is set to Wi-Fi only. Allow this one sync on the current network? Saved preferences will not change.", () -> command(() -> actions.syncNow(id, true)));
        } else command(() -> actions.syncNow(id, false));
    }

    private void onboarding() {
        if (onboardingVisible || store == null || store.snapshot().optBoolean("mobilePrompted")) return;
        onboardingVisible = true;
        new MaterialAlertDialogBuilder(this).setTitle("Default mobile data policy")
                .setMessage("May vaults use mobile data by default? Each vault can override this. Background sync is a separate opt-in, including during the initial download.")
                .setPositiveButton("Allow mobile data", (d, w) -> mobileDefault(true))
                .setNegativeButton("Wi-Fi only", (d, w) -> mobileDefault(false))
                .setCancelable(false).show();
    }

    private void mobileDefault(boolean allow) {
        mutate(config -> { put(config, "defaultMobile", allow); put(config, "mobilePrompted", true); });
        onboardingVisible = false;
    }

    private void settings() {
        JSONObject config = store.snapshot();
        LinearLayout body = column();
        MaterialCheckBox http = check(body, "Allow unencrypted HTTP (unsafe)", config.optBoolean("allowHttp"));
        text(body, "HTTP exposes credentials and traffic. HTTPS always verifies TLS certificates; this setting never bypasses TLS verification.", TextAppearance_Material3_BodyLarge);
        MaterialCheckBox mobile = check(body, "Global default: allow mobile data", config.optBoolean("defaultMobile"));
        text(body, "When off, inheriting vaults use Wi-Fi only. Explicit per-vault policies are unchanged.", TextAppearance_Material3_BodyLarge);
        new MaterialAlertDialogBuilder(this).setTitle(R.string.settings).setView(wrap(body))
                .setNegativeButton("Cancel", null).setPositiveButton("Save", (d, w) -> mutate(current -> {
                    put(current, "allowHttp", http.isChecked());
                    put(current, "defaultMobile", mobile.isChecked());
                    put(current, "mobilePrompted", true);
                })).show();
    }

    private void addServer() {
        LinearLayout body = column();
        EditText alias = input(body, "Server alias", false);
        EditText url = input(body, "Server address (https://server.example)", false);
        url.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        EditText password = input(body, "Server enrollment password", true);
        EditText device = input(body, "Device name", false);
        device.setText(android.os.Build.MODEL);
        TextView error = error(body, "");
        error.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        AlertDialog dialog = new MaterialAlertDialogBuilder(this).setTitle("Add server").setView(wrap(body))
                .setNegativeButton("Cancel", null).setPositiveButton("Enroll", null).create();
        dialog.setOnShowListener(d -> dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v -> {
            try {
                String address = validateUrl(url.getText().toString().trim(), store.snapshot().optBoolean("allowHttp"));
                if (alias.getText().toString().trim().isEmpty() || device.getText().toString().trim().isEmpty() || password.length() == 0) {
                    throw new IllegalArgumentException("Enter an alias, device name and enrollment password.");
                }
                String secret = password.getText().toString();
                command(() -> actions.addServer(alias.getText().toString().trim(), address, secret, device.getText().toString().trim()));
                password.setText("");
                dialog.dismiss();
            } catch (IllegalArgumentException e) { error.setText(e.getMessage()); }
        }));
        dialog.setOnDismissListener(d -> password.setText(""));
        dialog.getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        dialog.show();
    }

    private static String validateUrl(String value, boolean allowHttp) {
        try {
            URI uri = new URI(value);
            String scheme = uri.getScheme();
            if (!"https".equalsIgnoreCase(scheme) && !"http".equalsIgnoreCase(scheme)) throw new Exception();
            if (uri.getHost() == null || uri.getUserInfo() != null || uri.getFragment() != null || uri.getQuery() != null
                    || uri.getPort() > 65535 || uri.getPort() == 0
                    || (uri.getRawPath() != null && !uri.getRawPath().isEmpty() && !uri.getRawPath().equals("/"))) throw new Exception();
            if ("http".equalsIgnoreCase(scheme) && !allowHttp) {
                throw new IllegalArgumentException("HTTP is disabled. Use HTTPS, or explicitly enable Allow HTTP in Settings.");
            }
            return uri.toString();
        } catch (IllegalArgumentException e) { throw e; }
        catch (Exception e) { throw new IllegalArgumentException("Enter an HTTP(S) server origin without a path prefix, credentials, query or fragment."); }
    }

    private void listVaults(String serverId) {
        JSONObject config = store.snapshot();
        JSONObject serverConfig = findServer(config, serverId);
        if (serverConfig == null) return;
        try { validateUrl(serverConfig.optString("baseUrl"), config.optBoolean("allowHttp")); }
        catch (IllegalArgumentException e) { message("Server connection blocked", e.getMessage()); return; }
        AlertDialog loading = new MaterialAlertDialogBuilder(this).setTitle("Existing remote vaults")
                .setMessage("Loading… If this takes too long, cancel and check the server's enrollment and network status.")
                .setNegativeButton("Cancel", null).show();
        serverCommand(serverId, () -> actions.listVaults(serverId, result -> runOnUiThread(() -> {
            if (isDestroyed() || !loading.isShowing()) return;
            loading.dismiss();
            JSONObject server = findServer(store.snapshot(), serverId);
            if (server == null) return;
            Set<String> connected = new HashSet<>();
            JSONArray local = server.optJSONArray("vaults");
            for (int i = 0; i < local.length(); i++) connected.add(local.optJSONObject(i).optString("vaultId"));
            java.util.ArrayList<JSONObject> available = new java.util.ArrayList<>();
            java.util.ArrayList<String> labels = new java.util.ArrayList<>();
            if (result != null) for (int i = 0; i < result.length(); i++) {
                JSONObject remote = result.optJSONObject(i);
                if (remote == null) continue;
                String id = remote.optString("id", remote.optString("vaultId"));
                if (!id.isEmpty() && !connected.contains(id)) {
                    available.add(remote);
                    labels.add(label(remote, "name", id));
                }
            }
            if (available.isEmpty()) {
                message("No available vaults", "No unconnected remote vaults were returned. Check enrollment and server errors on the dashboard, then retry. Vault creation is not available here.");
                return;
            }
            new MaterialAlertDialogBuilder(this).setTitle("Connect existing vault")
                    .setItems(labels.toArray(new String[0]), (d, which) -> connectVault(serverId, available.get(which)))
                    .setNegativeButton("Cancel", null).show();
        })));
    }

    private void connectVault(String serverId, JSONObject remote) {
        String remoteId = remote.optString("id", remote.optString("vaultId"));
        String name = label(remote, "name", remoteId);
        LinearLayout body = column();
        text(body, "Connect “" + name + "” to a shared local folder. Existing files are supported and will be imported/merged by the first sync.", TextAppearance_Material3_BodyLarge);
        TextView folder = text(body, "No folder selected", TextAppearance_Material3_BodyLarge);
        folder.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        String[] path = {null};
        Consumer<String> selected = value -> { path[0] = value; folder.setText(value); };
        text(body, "Android All files access is required for ordinary-path sync; the selected folder, not all shared storage, is the actual sync scope. A folder-picker grant alone is not sufficient.", TextAppearance_Material3_BodyLarge);
        button(body, "Choose local folder…", () -> {
            if (!ensureStorageAccess()) return;
            folderResult = selected;
            Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION
                    | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION | Intent.FLAG_GRANT_PREFIX_URI_PERMISSION);
            try { startActivityForResult(intent, PICK_FOLDER); }
            catch (RuntimeException e) { folderResult = null; message("Folder picker unavailable", "Install or enable the system Files app and try again."); }
        });
        EditText key = input(body, "Vault recovery key", true);
        TextView error = error(body, "");
        error.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        AlertDialog dialog = new MaterialAlertDialogBuilder(this).setTitle("Connect vault").setView(wrap(body))
                .setNegativeButton("Cancel", null).setPositiveButton("Connect…", null).create();
        dialog.setOnShowListener(d -> dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v -> {
            if (!ensureStorageAccess()) return;
            if (path[0] == null || key.length() == 0) { error.setText("Select a supported local folder and enter the recovery key."); return; }
            confirm("Import and sync this folder?", "Folder: " + path[0] + "\nExisting files will participate in sync with “" + name + "”. Review the folder carefully; use a backup for important existing files. Root permissions and overlaps will be checked before connecting.", () -> {
                String secret = key.getText().toString();
                serverCommand(serverId, () -> actions.connectVault(serverId, remoteId, name, path[0], secret));
                key.setText("");
                dialog.dismiss();
            });
        }));
        dialog.setOnDismissListener(d -> { key.setText(""); if (folderResult == selected) folderResult = null; });
        dialog.getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        dialog.show();
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request != PICK_FOLDER) return;
        Consumer<String> callback = folderResult;
        folderResult = null;
        if (result != RESULT_OK || data == null || callback == null) return;
        Uri uri = data.getData();
        storage.execute(() -> {
            try {
                String path = resolvePrimaryTree(uri);
                // Only the selected path is retained. Native access uses the explicit
                // All files access grant, not an unnecessarily persisted SAF grant.
                runOnUiThread(() -> { if (!isDestroyed()) callback.accept(path); });
            } catch (Exception e) {
                runOnUiThread(() -> { if (!isDestroyed()) message("Unsupported folder", "Choose a folder under Internal storage in the system Files picker. Cloud providers, Downloads, SD cards and non-primary volumes are not supported. Shared-storage access must also be granted before sync."); });
            }
        });
    }

    private static String resolvePrimaryTree(Uri uri) throws Exception {
        if (uri == null || !"content".equals(uri.getScheme())
                || !"com.android.externalstorage.documents".equals(uri.getAuthority())
                || !DocumentsContract.isTreeUri(uri)) throw new IllegalArgumentException();
        String id = DocumentsContract.getTreeDocumentId(uri);
        if (!id.startsWith("primary:")) throw new IllegalArgumentException();
        String relative = id.substring("primary:".length());
        if (relative.startsWith("/") || relative.indexOf('\0') >= 0) throw new IllegalArgumentException();
        for (String segment : relative.split("/")) if (segment.equals("..") || segment.equals(".")) throw new IllegalArgumentException();
        File root = android.os.Environment.getExternalStorageDirectory().getCanonicalFile();
        File target = new File(root, relative).getCanonicalFile();
        if (!target.equals(root) && !target.toPath().startsWith(root.toPath())) throw new IllegalArgumentException();
        return target.getPath();
    }

    private boolean ensureStorageAccess() {
        if (android.os.Build.VERSION.SDK_INT < 30 || android.os.Environment.isExternalStorageManager()) return true;
        new MaterialAlertDialogBuilder(this).setTitle("Allow shared-storage access")
                .setMessage("Nanosync needs Android's All files access to sync ordinary local file paths. The folder you choose remains the actual sync scope; this grant does not connect other folders. A system folder-picker grant alone is not enough. Enable access in Android Settings, then return and choose/connect the folder again.")
                .setNegativeButton("Cancel", null).setPositiveButton("Open Android Settings", (d, w) -> {
                    try {
                        startActivity(new Intent(android.provider.Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION,
                                Uri.parse("package:" + getPackageName())));
                    } catch (RuntimeException e) {
                        message("Open Android Settings", "Go to Settings → Special app access → All files access → Nanosync, enable access, then return here.");
                    }
                }).show();
        return false;
    }

    private void backgroundChanged(String id, boolean enabled) {
        if (!enabled) { editVault(id, vault -> put(vault, "background", false)); return; }
        refresh(); // Permission/confirmation is not a saved preference yet.
        JSONObject vault = findVault(store.snapshot(), id);
        if (vault == null) return;
        confirm("Enable background sync?", "This vault may sync while the app is closed. Android displays an ongoing notification while sync runs. Mobile data and paused preferences still apply.", () -> {
            if (android.os.Build.VERSION.SDK_INT >= 33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS")
                    != android.content.pm.PackageManager.PERMISSION_GRANTED) {
                pendingBackground = id;
                requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, NOTIFICATIONS);
            } else enableBackground(id);
        });
    }

    private void enableBackground(String id) {
        editVault(id, vault -> put(vault, "background", true));
    }

    @Override public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grants) {
        super.onRequestPermissionsResult(requestCode, permissions, grants);
        if (requestCode != NOTIFICATIONS) return;
        String id = pendingBackground;
        pendingBackground = null;
        if (id == null) return;
        if (grants.length > 0 && grants[0] == android.content.pm.PackageManager.PERMISSION_GRANTED) {
            if (store == null) {
                pendingBackground = id;
                pendingBackgroundGranted = true;
            } else enableBackground(id);
        } else {
            new MaterialAlertDialogBuilder(this).setTitle("Background sync not enabled")
                    .setMessage("Allow Nanosync notifications in Android Settings, then enable background sync here again. Foreground Sync now is still available.")
                    .setNegativeButton("Not now", null).setPositiveButton("Notification settings", (d, w) -> {
                        try {
                            startActivity(new Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                                    .putExtra(android.provider.Settings.EXTRA_APP_PACKAGE, getPackageName()));
                        } catch (RuntimeException e) { message("Open Android Settings", "Open Nanosync's app settings and allow notifications."); }
                    }).show();
        }
    }

    private void editVault(String id, Consumer<JSONObject> edit) {
        mutate(config -> {
            JSONObject vault = findVault(config, id);
            if (vault != null) edit.accept(vault);
        });
    }

    private void mutate(Consumer<JSONObject> edit) {
        storage.execute(() -> {
            try {
                store.mutate(edit);
                runOnUiThread(() -> {
                    if (isDestroyed()) return;
                    refresh();
                    command(() -> actions.settingsChanged());
                });
            } catch (RuntimeException e) {
                runOnUiThread(() -> { if (!isDestroyed()) message("Settings not saved", "Check free device storage and retry. Your previous saved settings are unchanged."); });
            }
        });
    }

    private void serverCommand(String serverId, Runnable action) {
        JSONObject config = store.snapshot();
        JSONObject server = findServer(config, serverId);
        if (server == null) return;
        try { validateUrl(server.optString("baseUrl"), config.optBoolean("allowHttp")); }
        catch (IllegalArgumentException e) { message("Server connection blocked", e.getMessage()); return; }
        command(action);
    }

    private void command(Runnable action) {
        try { action.run(); }
        catch (RuntimeException e) { message("Action could not start", "Check connectivity, device approval and folder access, then retry. Any additional server or vault error appears on the dashboard."); }
    }

    private static JSONObject findServer(JSONObject config, String id) {
        JSONArray servers = config.optJSONArray("servers");
        for (int i = 0; i < servers.length(); i++) {
            JSONObject server = servers.optJSONObject(i);
            if (server.optString("id").equals(id)) return server;
        }
        return null;
    }

    private static void put(JSONObject object, String key, Object value) {
        try { object.put(key, value); }
        catch (JSONException e) { throw new IllegalArgumentException("Invalid setting", e); }
    }

    private static String label(JSONObject value, String key, String fallback) {
        String label = value.optString(key, "");
        return label.isEmpty() ? fallback : label;
    }

    private static String value(JSONObject object, String key, String fallback) {
        return object.isNull(key) || object.optString(key).isEmpty() ? fallback : object.optString(key);
    }

    private void showSyncProgress(JSONObject vault) {
        if (!vault.optBoolean("running")) return;
        Double fraction = actions.downloadFraction(vault.optString("id"));
        LinearProgressIndicator bar = new LinearProgressIndicator(this);
        bar.setIndeterminate(fraction == null);
        if (fraction != null) bar.setProgress((int) Math.round(fraction * bar.getMax()));
        String name = label(vault, "name", "Vault");
        bar.setContentDescription(fraction == null ? "Syncing " + name : "Current download in " + name);
        content.addView(bar, new LinearLayout.LayoutParams(-1, -2));
    }

    private static String lastSuccess(JSONObject vault) {
        Object time = vault.opt("lastSuccess");
        if (time instanceof Number && ((Number) time).longValue() > 0) {
            return DateFormat.getDateTimeInstance().format(new Date(((Number) time).longValue()));
        }
        return value(vault, "lastSuccess", "Never");
    }

    private LinearLayout column() {
        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        int padding = dp(24);
        layout.setPadding(padding, padding, padding, padding);
        return layout;
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    private void divider(LinearLayout parent) {
        MaterialDivider line = new MaterialDivider(this);
        LinearLayout.LayoutParams spacing = new LinearLayout.LayoutParams(-1, -2);
        spacing.setMargins(0, dp(16), 0, dp(16));
        parent.addView(line, spacing);
    }

    private ScrollView wrap(LinearLayout body) {
        ScrollView view = new ScrollView(this);
        view.addView(body);
        return view;
    }

    private TextView text(LinearLayout parent, String value, int appearance) {
        TextView view = new MaterialTextView(this);
        view.setText(value);
        view.setTextAppearance(appearance);
        view.setTextColor(MaterialColors.getColor(view, appearance == TextAppearance_Material3_BodyMedium
                ? attr.colorOnSurfaceVariant : attr.colorOnSurface));
        view.setPadding(0, dp(4), 0, dp(4));
        view.setTextIsSelectable(true);
        parent.addView(view);
        return view;
    }

    private void heading(String label) {
        TextView view = text(content, label, TextAppearance_Material3_TitleMedium);
        view.setTextIsSelectable(false);
        view.setAccessibilityHeading(true);
    }

    private TextView error(LinearLayout parent, String value) {
        TextView view = text(parent, value, TextAppearance_Material3_BodyMedium);
        view.setTextColor(MaterialColors.getColor(view, androidx.appcompat.R.attr.colorError));
        return view;
    }

    private MaterialButton button(LinearLayout parent, String label, Runnable action) {
        return button(parent, label, attr.materialButtonOutlinedStyle, action);
    }

    private MaterialButton button(LinearLayout parent, String label, int styleAttr, Runnable action) {
        MaterialButton view = new MaterialButton(this, null, styleAttr);
        view.setText(label);
        view.setSingleLine(false);
        view.setMinHeight(dp(48));
        view.setOnClickListener(v -> action.run());
        parent.addView(view, new LinearLayout.LayoutParams(-1, -2));
        return view;
    }

    private MaterialCheckBox check(LinearLayout parent, String label, boolean checked) {
        MaterialCheckBox view = new MaterialCheckBox(this);
        view.setText(label);
        view.setChecked(checked);
        view.setMinHeight(dp(48));
        parent.addView(view, new LinearLayout.LayoutParams(-1, -2));
        return view;
    }

    private void toggle(String label, boolean checked, Consumer<Boolean> change) {
        MaterialSwitch view = new MaterialSwitch(this);
        view.setText(label);
        view.setChecked(checked);
        view.setMinHeight(dp(48));
        view.setSwitchPadding(dp(12));
        view.setOnCheckedChangeListener((button, value) -> change.accept(value));
        content.addView(view, new LinearLayout.LayoutParams(-1, -2));
    }

    private EditText input(LinearLayout parent, String hint, boolean secret) {
        TextInputLayout field = new TextInputLayout(this);
        field.setHint(hint);
        EditText view = new TextInputEditText(field.getContext());
        view.setSingleLine(true);
        if (secret) {
            view.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD | InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS);
            view.setImeOptions(android.view.inputmethod.EditorInfo.IME_FLAG_NO_PERSONALIZED_LEARNING);
            view.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS);
            view.setSaveEnabled(false);
        } else {
            view.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES);
        }
        field.addView(view, new LinearLayout.LayoutParams(-1, -2));
        LinearLayout.LayoutParams spacing = new LinearLayout.LayoutParams(-1, -2);
        spacing.setMargins(0, dp(4), 0, dp(8));
        parent.addView(field, spacing);
        return view;
    }

    private void confirm(String title, String message, Runnable yes) {
        new MaterialAlertDialogBuilder(this).setTitle(title).setMessage(message)
                .setNegativeButton("Cancel", null).setPositiveButton("Continue", (d, w) -> yes.run()).show();
    }

    private void message(String title, String message) {
        if (!isDestroyed()) new MaterialAlertDialogBuilder(this).setTitle(title).setMessage(message).setPositiveButton("OK", null).show();
    }
}
