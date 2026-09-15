/** Turns a Firebase / app error into a sentence an administrator can act on. */
export function friendlyError(err) {
  const code = err?.code || err?.message || "";
  if (code.includes("permission-denied")) {
    return "Firestore refused the change. Make sure the admin security rules are published and your UID has a document in the admins collection.";
  }
  if (code.includes("unavailable") || code.includes("network-request-failed")) {
    return "You appear to be offline. Check your connection and try again.";
  }
  if (code === "NOT_BORROWED") return "This box is not currently borrowed.";
  if (code === "NOT_FOUND") return "That document no longer exists.";
  if (code === "ALREADY_EXISTS") return "A box with that id already exists.";
  if (code === "IS_BORROWED") return "Return the item before deleting its box.";
  return err?.message || "Something went wrong. Please try again.";
}

export function friendlyAuthError(err) {
  switch (err?.code) {
    case "auth/invalid-email":
      return "Enter a valid e-mail address.";
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "Incorrect e-mail or password.";
    case "auth/too-many-requests":
      return "Too many attempts. Wait a moment and try again.";
    case "auth/user-disabled":
      return "This account has been disabled.";
    case "auth/network-request-failed":
      return "Network error. Check your connection.";
    default:
      return err?.message || "Sign-in failed.";
  }
}
