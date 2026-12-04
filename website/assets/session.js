// De sessie blijft binnen geopende tabbladen op dezelfde website.
const sessionKey = "archief-account";
const oldAdminToken = sessionStorage.getItem("hkh-redactie-sessie");
if (oldAdminToken && !sessionStorage.getItem(sessionKey)) sessionStorage.setItem(sessionKey, oldAdminToken);
sessionStorage.removeItem("hkh-redactie-sessie");
const sessionChannel = typeof BroadcastChannel === "function" ? new BroadcastChannel("hkh-aanmelding") : null;
const sessionRequest = crypto.randomUUID();
let receivedSession;
const sharedSessionReady = new Promise(resolve => {
  receivedSession = resolve;
  if (sessionStorage.getItem(sessionKey) || !sessionChannel) return resolve();
  sessionChannel.postMessage({type:"vraag", request:sessionRequest});
  setTimeout(resolve, 180);
});
function endSession() {
  sessionStorage.removeItem(sessionKey);
  sessionChannel?.postMessage({type:"uitloggen"});
}
if (sessionChannel) sessionChannel.onmessage = ({data}) => {
  const token = sessionStorage.getItem(sessionKey);
  if (data.type === "vraag" && token) sessionChannel.postMessage({type:"antwoord",request:data.request,token});
  if (data.type === "antwoord" && !token && data.request === sessionRequest) {
    sessionStorage.setItem(sessionKey,data.token);
    receivedSession();
    window.dispatchEvent(new Event("hkh-account"));
  }
  if (data.type === "uitloggen" && token) {
    sessionStorage.removeItem(sessionKey);
    location.reload();
  }
};
