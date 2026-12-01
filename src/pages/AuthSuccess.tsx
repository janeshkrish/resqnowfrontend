
import { useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { apiUrl } from "@/lib/api";
import { finishGoogleSignIn } from "@/lib/googleSignIn";

// Google sends people here with a one-time code (checklist #11). A login token in the
// address is never accepted: someone else's link must not sign you in to their account.
let handledCode: string | null = null;

const AuthSuccess = () => {
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();

    useEffect(() => {
        const handleAuth = async () => {
            const code = searchParams.get("code");
            const error = searchParams.get("error");

            if (error || !code) {
                toast.error("Google sign-in did not work. Please try again.");
                navigate("/login", { replace: true });
                return;
            }
            if (handledCode === code) return; // React may run this twice; the code works once.
            handledCode = code;
            // Take the code out of the address straight away (history, screenshots, shared links).
            window.history.replaceState(window.history.state, "", "/auth/success");

            try {
                const token = await finishGoogleSignIn(code);

                // Verify token and get user details
                const response = await fetch(apiUrl("/api/auth/verify"), {
                    headers: {
                        'Authorization': `Bearer ${token}`
                    }
                });

                if (!response.ok) {
                    throw new Error("Token verification failed");
                }

                const data = await response.json();
                const { user } = data;

                localStorage.setItem("resqnow_user_token", token);
                localStorage.setItem("isAuthenticated", "true"); // For non-React guards
                // Store user profile
                localStorage.setItem("resqnow_user_profile", JSON.stringify(user));

                toast.success(`Welcome back, ${user.full_name || 'User'}!`);

                // Handle return URL
                const returnUrl = sessionStorage.getItem('returnUrl');
                if (returnUrl) {
                    sessionStorage.removeItem('returnUrl');
                    window.location.href = returnUrl;
                } else {
                    window.location.href = "/";
                }

            } catch (err) {
                console.error("Google sign-in could not finish:", err instanceof Error ? err.message : err);
                toast.error(err instanceof Error && err.message ? err.message : "Authentication error. Please login again.");
                navigate("/login", { replace: true });
            }
        };

        handleAuth();
    }, [searchParams, navigate]);

    return (
        <div className="min-h-screen flex flex-col items-center justify-center bg-muted">
            <Loader2 className="h-10 w-10 animate-spin text-primary mb-4" />
            <h2 className="text-xl font-semibold text-muted-foreground">Logging you in...</h2>
            <p className="text-muted-foreground/80 text-sm mt-2">Please wait while we verify your credentials.</p>
        </div>
    );
};

export default AuthSuccess;
