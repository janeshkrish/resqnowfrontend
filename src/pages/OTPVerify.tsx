import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { useEmailCode } from "@/hooks/use-email-code";
import { KeyRound, Mail, AlertCircle } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";

const OTPVerify = () => {
    const { form, onSubmit, isLoading, error, email, resend, resending, resent, secondsLeft } = useEmailCode();

    if (!email) return null;

    return (
        <div className="min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-primary/5 via-background to-accent/5">
            <div className="w-full max-w-md">
                <div className="text-center mb-8">
                    <h1 className="text-4xl font-bold bg-gradient-to-r from-primary to-accent bg-clip-text text-transparent mb-2">
                        Verify Email
                    </h1>
                    <p className="text-muted-foreground">Enter the code sent to {email}</p>
                </div>

                <Card className="border-2 shadow-2xl backdrop-blur">
                    <CardHeader className="space-y-2 pb-4">
                        <CardTitle className="text-2xl font-bold text-center">Enter the code</CardTitle>
                        <CardDescription className="text-center">Check your inbox, and your spam folder too.</CardDescription>
                    </CardHeader>

                    <CardContent className="space-y-4">
                        {error && (
                            <Alert variant="destructive" className="animate-in fade-in-50">
                                <AlertCircle className="h-4 w-4" />
                                <AlertDescription>{error}</AlertDescription>
                            </Alert>
                        )}

                        <Form {...form}>
                            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                                <FormField
                                    control={form.control}
                                    name="otp"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>One-Time Password</FormLabel>
                                            <div className="relative">
                                                <KeyRound className="absolute left-3 top-3 h-5 w-5 text-muted-foreground" />
                                                <FormControl>
                                                    <Input
                                                        placeholder="123456"
                                                        inputMode="numeric"
                                                        autoComplete="one-time-code"
                                                        className="pl-10 h-12 text-center tracking-widest text-lg"
                                                        maxLength={6}
                                                        {...field}
                                                    />
                                                </FormControl>
                                            </div>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />

                                <Button
                                    type="submit"
                                    className="w-full h-12 text-base font-semibold"
                                    disabled={isLoading}
                                >
                                    {isLoading ? "Verifying..." : "Verify & Create Account"}
                                </Button>
                            </form>
                        </Form>

                        {resent && <p role="status" className="text-center text-sm">We sent a new code. The old one no longer works.</p>}
                        <Button type="button" variant="ghost" className="w-full" disabled={secondsLeft > 0 || resending} onClick={() => void resend()}>
                            {resending ? "Sending…" : secondsLeft > 0 ? `Resend code in ${secondsLeft} s` : "Resend code"}
                        </Button>
                    </CardContent>
                </Card>
            </div>
        </div>
    );
};

export default OTPVerify;
