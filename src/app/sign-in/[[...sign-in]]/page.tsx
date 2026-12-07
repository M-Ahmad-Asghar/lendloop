import { SignIn } from "@clerk/nextjs";
import { AuthFrame } from "@/components/landing/AuthFrame";

export default function SignInPage() {
  return (
    <AuthFrame fields={1} loadingLabel="Loading the sign-in form" title="Welcome back" body="Sign in to borrow from neighbours or answer requests for your tools.">
      <SignIn />
    </AuthFrame>
  );
}
