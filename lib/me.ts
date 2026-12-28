/** One identity per tab, so a second tab can play the guest. */
export function myId() {
  let id = sessionStorage.getItem("me");
  if (!id) {
    id = crypto.getRandomValues(new Uint32Array(2)).join("-");
    sessionStorage.setItem("me", id);
  }
  return id;
}
