"use client";

// Account: who's signed in, password reset, sign out and account deletion.

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { deleteDoc, doc, getDoc } from "firebase/firestore";
import { deleteUser, sendPasswordResetEmail, signOut } from "firebase/auth";
import { toast } from "react-toastify";
import { KeyRound, LogOut, Trash2 } from "lucide-react";
import { auth, db } from "@/lib/firebaseConfig";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Card, PageHeader } from "@/components/dashboard/ui";
import AccountShell from "@/components/dashboard/AccountShell";

// Firebase only deletes accounts that signed in recently.
const RECENT_SIGN_IN_MS = 5 * 60 * 1000;

export default function AccountPage() {
    const { user, loading } = useAuth();
    const router = useRouter();
    const [name, setName] = useState("");
    const [confirmDelete, setConfirmDelete] = useState(false);
    const [deleting, setDeleting] = useState(false);

    useEffect(() => {
        if (!loading && !user) router.push("/log-in?mode=login");
    }, [loading, user, router]);

    useEffect(() => {
        if (!user) return;
        getDoc(doc(db, "users", user.uid))
            .then((snap) => setName((snap.exists() && snap.data().name) || user.displayName || ""))
            .catch(() => setName(user.displayName || ""));
    }, [user]);

    if (!user) return null;

    const resetPassword = async () => {
        if (!user.email) return;
        try {
            await sendPasswordResetEmail(auth, user.email);
            toast.success(`We sent a reset link to ${user.email}.`);
        } catch {
            toast.error("We couldn't send the reset email. Please try again.");
        }
    };

    const logOut = async () => {
        router.push("/");
        await signOut(auth);
    };

    const deleteAccount = async () => {
        const lastSignIn = Date.parse(user.metadata.lastSignInTime || "");
        if (!lastSignIn || Date.now() - lastSignIn > RECENT_SIGN_IN_MS) {
            toast.info("For your security, please log in again, then delete your account.");
            await signOut(auth);
            router.push("/log-in?mode=login");
            return;
        }
        setDeleting(true);
        try {
            // The wedding goes first, so the site and RSVPs stop at once.
            await deleteDoc(doc(db, "weddingApps", user.uid)).catch(() => undefined);
            await deleteDoc(doc(db, "users", user.uid)).catch(() => undefined);
            await deleteUser(user);
            router.push("/");
            toast.success("Your account has been deleted.");
        } catch (err) {
            console.error("Account deletion failed:", err);
            toast.error("We couldn't delete your account. Please log in again and retry.");
            setDeleting(false);
        }
    };

    return (
        <AccountShell>
            <PageHeader eyebrow="Account" title="Your account" />
            <div className="space-y-6">
                <Card title="Signed in as">
                    <p className="text-lg font-medium text-foreground">{name || "—"}</p>
                    <p className="text-sm text-muted-foreground">{user.email}</p>
                </Card>

                <Card title="Password" description="We'll email you a link to choose a new password.">
                    <Button variant="outline" onClick={resetPassword} disabled={!user.email}>
                        <KeyRound /> Send reset link
                    </Button>
                </Card>

                <Card title="Session">
                    <Button variant="outline" onClick={logOut}>
                        <LogOut /> Log out
                    </Button>
                </Card>

                <Card title="Delete account" description="Removes your account and takes your wedding site offline. This can't be undone.">
                    <Button variant="outline" className="border-destructive/40 text-destructive hover:bg-destructive/5" onClick={() => setConfirmDelete(true)}>
                        <Trash2 /> Delete my account
                    </Button>
                </Card>
            </div>

            <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Delete your account?</DialogTitle>
                        <DialogDescription>
                            Your wedding site, guest app access and saved details will be removed. Guests won&rsquo;t be able to RSVP. This can&rsquo;t be undone.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setConfirmDelete(false)}>
                            Keep my account
                        </Button>
                        <Button className="bg-destructive text-white hover:bg-destructive/90" onClick={deleteAccount} disabled={deleting}>
                            {deleting ? "Deleting…" : "Delete account"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </AccountShell>
    );
}
