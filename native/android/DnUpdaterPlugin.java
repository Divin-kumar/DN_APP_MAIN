package com.dn.offline;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.ConnectivityManager;
import android.net.NetworkCapabilities;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONObject;
import java.io.*;
import java.net.URL;
import javax.net.ssl.HttpsURLConnection;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.Locale;
import java.util.concurrent.Executors;
import java.util.concurrent.ExecutorService;

@CapacitorPlugin(name = "DnUpdater")
public class DnUpdaterPlugin extends Plugin {
    private static final String ROOT = "https://github.com/Divin-kumar/DN_APP_MAIN/releases/download/";
    private static final String MANIFEST = ROOT + "dn-android-latest/update.json";
    private static final long MAX_APK = 150L * 1024 * 1024;
    private final ExecutorService executor = Executors.newSingleThreadExecutor();

    private static long version(PackageInfo info) {
        return Build.VERSION.SDK_INT >= 28 ? info.getLongVersionCode() : info.versionCode;
    }
    private static int signatureFlags() {
        return Build.VERSION.SDK_INT >= 28 ? PackageManager.GET_SIGNING_CERTIFICATES : PackageManager.GET_SIGNATURES;
    }
    private PackageInfo installed() throws Exception {
        return getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), signatureFlags());
    }
    private static Signature[] signers(PackageInfo info) {
        return Build.VERSION.SDK_INT >= 28
            ? (info.signingInfo == null ? null : info.signingInfo.getApkContentsSigners()) : info.signatures;
    }
    private static boolean sameSigner(PackageInfo a, PackageInfo b) {
        Signature[] x = signers(a), y = signers(b);
        return x != null && y != null && x.length == 1 && y.length == 1 && x[0].equals(y[0]);
    }
    private static String hex(byte[] bytes) {
        StringBuilder result = new StringBuilder();
        for (byte b : bytes) result.append(String.format(Locale.ROOT, "%02x", b & 255));
        return result.toString();
    }
    private static HttpsURLConnection connect(String address) throws Exception {
        URL url = new URL(address);
        for (int i = 0; i < 6; i++) {
            String host = url.getHost().toLowerCase(Locale.ROOT);
            if (!"https".equals(url.getProtocol()) || url.getUserInfo() != null
                || (url.getPort() != -1 && url.getPort() != 443)
                || !(host.equals("github.com") || host.equals("release-assets.githubusercontent.com")
                     || host.equals("objects.githubusercontent.com"))) throw new IOException("Untrusted update server.");
            HttpsURLConnection conn = (HttpsURLConnection) url.openConnection();
            conn.setConnectTimeout(15000);
            conn.setReadTimeout(30000);
            conn.setInstanceFollowRedirects(false);
            conn.setUseCaches(false);
            conn.setRequestProperty("Accept-Encoding", "identity");
            conn.setRequestProperty("User-Agent", "DN-Android-Updater");
            int code = conn.getResponseCode();
            if (code >= 300 && code < 400) {
                String next = conn.getHeaderField("Location");
                conn.disconnect();
                if (next == null) throw new IOException("Invalid update redirect.");
                url = new URL(url, next);
                continue;
            }
            return conn;
        }
        throw new IOException("Too many update redirects.");
    }
    private JSONObject manifest() throws Exception {
        HttpsURLConnection c = connect(MANIFEST);
        try {
            if (c.getResponseCode() == 404) return null;
            if (c.getResponseCode() != 200) throw new IOException("Update service unavailable.");
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            try (InputStream in = c.getInputStream()) {
                byte[] buf = new byte[4096]; int n;
                while ((n = in.read(buf)) != -1) {
                    if (out.size() + n > 32768) throw new IOException("Update manifest too large.");
                    out.write(buf, 0, n);
                }
            }
            JSONObject m = new JSONObject(new String(out.toByteArray(), StandardCharsets.UTF_8));
            long code = m.getLong("versionCode"), size = m.getLong("size");
            String tag = "dn-android-" + code;
            if (!getContext().getPackageName().equals(m.getString("appId")) ||
                code < 2 || code > 2100000000L || size < 1 || size > MAX_APK ||
                !m.getString("sha256").matches("[a-f0-9]{64}") ||
                !m.getString("versionName").matches("[0-9A-Za-z. +_-]{1,64}") ||
                !m.getString("url").equals(ROOT + tag + "/DN.apk"))
                throw new IOException("Invalid DN update manifest.");
            return m;
        } finally { c.disconnect(); }
    }
    @PluginMethod public void getInfo(PluginCall call) {
        try {
            PackageInfo p = installed();
            JSObject out = new JSObject();
            out.put("versionCode", version(p)); out.put("versionName", p.versionName);
            call.resolve(out);
        } catch (Exception e) { call.reject("Cannot read installed version."); }
    }
    @PluginMethod public void check(PluginCall call) {
        executor.execute(() -> {
            try {
                PackageInfo p = installed();
                JSONObject m = manifest();
                JSObject out = new JSObject();
                out.put("available", m != null && m.getLong("versionCode") > version(p));
                out.put("published", m != null);
                if (m != null) {
                    out.put("versionCode", m.getLong("versionCode"));
                    out.put("versionName", m.getString("versionName"));
                    out.put("size", m.getLong("size"));
                }
                call.resolve(out);
            } catch (Exception e) { call.reject("Could not check for updates. Check your connection and retry."); }
        });
    }
    private boolean wifiAvailable() {
        ConnectivityManager cm = (ConnectivityManager) getContext().getSystemService(Context.CONNECTIVITY_SERVICE);
        NetworkCapabilities caps = cm == null ? null : cm.getNetworkCapabilities(cm.getActiveNetwork());
        return caps != null && caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI);
    }
    @PluginMethod public void downloadAndInstall(PluginCall call) {
        Integer requested = call.getInt("versionCode");
        boolean wifiOnly = Boolean.TRUE.equals(call.getBoolean("wifiOnly", true));
        if (requested == null || requested < 2) { call.reject("Check for an update first."); return; }
        executor.execute(() -> {
            File apk = null;
            try {
                if (wifiOnly && !wifiAvailable()) throw new IOException("Connect to Wi-Fi or disable Wi-Fi only.");
                PackageInfo current = installed();
                JSONObject m = manifest();
                if (m == null || m.getLong("versionCode") != requested || requested <= version(current))
                    throw new IOException("Update changed. Check again.");
                PackageManager pm = getContext().getPackageManager();
                if (Build.VERSION.SDK_INT >= 26 && !pm.canRequestPackageInstalls()) {
                    getActivity().runOnUiThread(() -> {
                        try {
                            Intent i = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                                Uri.parse("package:" + getContext().getPackageName()));
                            getActivity().startActivity(i);
                            JSObject result = new JSObject(); result.put("status", "permission");
                            call.resolve(result);
                        } catch (Exception e) { call.reject("Allow installs from DN in Android settings."); }
                    });
                    return;
                }
                File dir = new File(getContext().getCacheDir(), "dn-updates");
                if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("Cannot prepare update storage.");
                File[] old = dir.listFiles();
                if (old != null) for (File f : old) if (f.isFile()) f.delete();
                apk = new File(dir, "DN-" + requested + ".apk");
                HttpsURLConnection c = connect(m.getString("url"));
                long total = m.getLong("size"), count = 0;
                int last = -1;
                MessageDigest digest = MessageDigest.getInstance("SHA-256");
                try {
                    if (c.getResponseCode() != 200) throw new IOException("Update download unavailable.");
                    try (InputStream in = c.getInputStream(); FileOutputStream out = new FileOutputStream(apk)) {
                        byte[] buf = new byte[65536]; int n;
                        while ((n = in.read(buf)) != -1) {
                            if (wifiOnly && !wifiAvailable()) throw new IOException("Wi-Fi disconnected. Retry the update.");
                            count += n;
                            if (count > total) throw new IOException("Unexpected update size.");
                            digest.update(buf, 0, n); out.write(buf, 0, n);
                            int pct = (int)(count * 100 / total);
                            if (pct != last) { last = pct; JSObject p = new JSObject(); p.put("percent", pct); notifyListeners("progress", p); }
                        }
                    }
                } finally { c.disconnect(); }
                if (count != total || !hex(digest.digest()).equals(m.getString("sha256")))
                    throw new IOException("Update integrity verification failed.");
                PackageInfo candidate = pm.getPackageArchiveInfo(apk.getAbsolutePath(), signatureFlags());
                if (candidate == null || !current.packageName.equals(candidate.packageName)
                    || version(candidate) != requested || !sameSigner(current, candidate))
                    throw new IOException("Update signature or package does not match this installation.");
                final File verified = apk;
                getActivity().runOnUiThread(() -> {
                    try {
                        Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".dnupdates", verified);
                        Intent i = new Intent(Intent.ACTION_VIEW);
                        i.setDataAndType(uri, "application/vnd.android.package-archive");
                        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        getActivity().startActivity(i);
                        JSObject result = new JSObject(); result.put("status", "installer");
                        call.resolve(result);
                    } catch (Exception e) { verified.delete(); call.reject("Android installer could not be opened."); }
                });
            } catch (Exception e) {
                if (apk != null) apk.delete();
                call.reject(e instanceof IOException ? e.getMessage() : "Update could not be verified or installed.");
            }
        });
    }
}
