/**
 * Chrome fires its event once per page load, often before React is ready, so this runs inline from the root
 * layout and keeps it. preventDefault also stops Chrome showing a second install bar of its own.
 */
export const installCaptureScript = `addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.__installPrompt=e;dispatchEvent(new Event("installpromptready"))});`;
