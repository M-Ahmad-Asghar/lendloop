import { SignUp } from "@clerk/nextjs";
import { AuthFrame } from "@/components/landing/AuthFrame";

export default function SignUpPage() {
  return (
    <AuthFrame fields={2} loadingLabel="Loading the sign-up form" title="Join your neighbourhood shelf" body="Make an account to list tools and request to borrow.">
      <SignUp />
    </AuthFrame>
  );
}
