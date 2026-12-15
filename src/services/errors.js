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
  if (code === "INVALID_BOX_NUMBER") return "Choose a valid box number within the tower limit.";
  if (code === "IS_BORROWED") return "Return the item before deleting its box.";
  if (code === "INVALID_EQUIPMENT_STATUS") return "Choose a valid equipment status.";
  if (code === "RFID_IN_USE") return "That RFID UID is already active on another borrower.";
  if (code === "ACCOUNT_NOT_APPROVED") return "Approve the borrower before assigning an RFID card.";
  if (code === "INVALID_RFID") return "Enter a valid RFID UID.";
  if (code === "INVALID_AUDIT_REASON") return "Enter a reason between 5 and 500 characters.";
  if (code === "EXTENSION_ALREADY_REVIEWED") return "Another administrator has already reviewed this request.";
  if (code === "EXTENSION_LOAN_NOT_ACTIVE") return "This loan has ended or no longer belongs to the requester; the extension cannot be approved.";
  if (code === "EXTENSION_LOAN_CHANGED") return "The loan due time changed after this request was submitted. Refresh and review the current request state.";
  if (code === "INVALID_EXTENSION_DECISION") return "Enter a valid decision and a reason between 5 and 500 characters.";
  if (code === "INVALID_INCIDENT_STATUS") return "Choose a valid incident review status.";
  if (code === "INCIDENT_REASON_REQUIRED") return "A dismissal reason of at least 5 characters is required.";
  if (code === "INVALID_INCIDENT_NOTE") return "Keep the incident note under 1,000 characters.";
  if (code === "INVALID_INCIDENT") return "This incident record could not be identified.";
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
