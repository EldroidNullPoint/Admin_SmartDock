import { Link } from "react-router-dom";
import { EmptyState } from "../components/ui";

export default function NotFoundPage() {
  return (
    <EmptyState
      title="Page not found"
      hint="That link does not exist on the administrator dashboard."
      action={
        <Link className="btn btn-primary" to="/">
          Back to dashboard
        </Link>
      }
    />
  );
}
