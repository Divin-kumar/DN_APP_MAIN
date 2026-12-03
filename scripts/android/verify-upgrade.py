"""Exercise both release APKs on an empty CI emulator using only Android UI and adb."""
import re
import subprocess
import sys
import time
import xml.etree.ElementTree as ET

PACKAGE = "com.dn.offline.stable"
ACTIVITY = PACKAGE + "/com.dn.offline.MainActivity"


def adb(*args):
    return subprocess.check_output(["adb", *args], text=True, timeout=45).strip()


def find_control(label):
    deadline = time.monotonic() + 90
    last = []
    while time.monotonic() < deadline:
        try:
            adb("shell", "uiautomator", "dump", "/sdcard/dn-ui.xml")
            tree = ET.fromstring(adb("exec-out", "cat", "/sdcard/dn-ui.xml"))
            last = [(n.get("text", ""), n.get("content-desc", "")) for n in tree.iter("node")]
            for node in tree.iter("node"):
                if label in [node.get("text", "").strip(), node.get("content-desc", "").strip()]:
                    return node
        except (subprocess.SubprocessError, ET.ParseError):
            pass
        time.sleep(1)
    raise RuntimeError(f"Could not find {label!r} on the test device: {last[-50:]}")


def tap(label):
    node = find_control(label)
    left, top, right, bottom = map(int, re.findall(r"\d+", node.attrib["bounds"]))
    adb("shell", "input", "tap", str((left + right) // 2), str((top + bottom) // 2))


def launch():
    result = adb("shell", "am", "start", "-W", "-n", ACTIVITY)
    if "Status: ok" not in result:
        raise RuntimeError(result)


def installation_identity():
    details = adb("shell", "dumpsys", "package", PACKAGE)
    install_time = re.search(r"firstInstallTime=([^\r\n]+)", details)
    uid = re.search(r"\b(?:appId|userId)=(\d+)", details)
    if not uid or not install_time:
        raise RuntimeError("Android did not return the installed package identity")
    return uid[1], install_time[1]


if adb("shell", "getprop", "ro.kernel.qemu") != "1":
    raise RuntimeError("This test requires a disposable Android emulator")
baseline, update = sys.argv[1:]
adb("shell", "input", "keyevent", "KEYCODE_WAKEUP")
adb("shell", "wm", "dismiss-keyguard")
adb("shell", "cmd", "uimode", "night", "no")
adb("install", baseline)
launch()
tap("Open profile and account menu")
find_control("My DN")
tap("Open profile and account menu")
# A real DN preference goes through the same WebView storage used on a phone.
tap("Switch to light mode")
find_control("Switch to dark mode")
identity = installation_identity()
adb("shell", "am", "force-stop", PACKAGE)
result = adb("install", "-r", update)
if "Success" not in result or installation_identity() != identity:
    raise RuntimeError("Android did not preserve the installed application")
launch()
find_control("Switch to dark mode")
tap("Open profile and account menu")
find_control("DN")
print("Passed: Android updated in place, retained the installation and saved DN theme, and displayed My DN → DN.")
