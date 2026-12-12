import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

import { AuthProvider } from "@/components/AuthProvider";
import AuthGate from "@/components/AuthGate";
import { LanguageProvider } from "@/components/LanguageProvider";
import LoginScreen from "@/components/LoginScreen";
import {
  enterLocalDemo,
  isValidEmail,
  localSession,
  localSignIn,
  localSignOut,
  localSignUp,
  normalizeEmail,
  sha256Hex,
} from "@/lib/auth";

/** Local accounts (the keyless path) + the login screen that guards the app. */

beforeEach(() => {
  window.localStorage.clear();
  // English makes the assertions readable; the provider hydrates it on mount.
  window.localStorage.setItem("dukaan-saathi-lang-v1", "en");
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("sha256Hex", () => {
  it("matches the published test vector", () => {
    expect(sha256Hex("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });

  it("is stable and length-correct for longer input", () => {
    const hash = sha256Hex("raju kirana store ".repeat(20));
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(sha256Hex("raju kirana store ".repeat(20))).toBe(hash);
  });
});

describe("validation", () => {
  it("normalizes and checks emails", () => {
    expect(normalizeEmail("  Shop@Example.COM ")).toBe("shop@example.com");
    expect(isValidEmail("shop@example.com")).toBe(true);
    expect(isValidEmail("not-an-email")).toBe(false);
    expect(isValidEmail("a@b")).toBe(false);
  });
});

describe("local accounts", () => {
  it("signs up, signs in, and rejects wrong passwords", async () => {
    const created = await localSignUp("Raju@Example.com", "chai123", "kn");
    expect(created.ok).toBe(true);
    if (created.ok) expect(created.user.lang).toBe("kn");

    const dup = await localSignUp("raju@example.com", "other99", "en");
    expect(dup).toEqual({ ok: false, error: "auth.errTaken" });

    const wrong = await localSignIn("raju@example.com", "wrong-pass");
    expect(wrong).toEqual({ ok: false, error: "auth.errCreds" });

    const right = await localSignIn("RAJU@example.com", "chai123");
    expect(right.ok).toBe(true);
  });

  it("rejects invalid emails and short passwords with i18n keys", async () => {
    expect(await localSignUp("nope", "long-enough", "en")).toEqual({
      ok: false,
      error: "auth.errEmail",
    });
    expect(await localSignUp("ok@example.com", "123", "en")).toEqual({
      ok: false,
      error: "auth.errPassword",
    });
  });

  it("keeps the session pointing at the signed-in account", async () => {
    await localSignUp("meena@example.com", "mehandi1", "hi");
    expect(localSession()).toBeNull();

    window.localStorage.setItem(
      "dukaan-saathi-session-v1",
      JSON.stringify({ email: "meena@example.com" }),
    );
    const session = localSession();
    expect(session?.user.email).toBe("meena@example.com");
    expect(session?.user.lang).toBe("hi");

    localSignOut();
    expect(localSession()).toBeNull();
  });

  it("reuses one demo account no matter how often it is tapped", async () => {
    const first = await enterLocalDemo();
    const second = await enterLocalDemo();
    expect(first.ok && second.ok).toBe(true);
    expect(localSession()?.user.email).toBe("demo@dukaan.in");
    expect(window.localStorage.getItem("dukaan-saathi-accounts-v1")).not.toBeNull();
  });
});

/* -------------------------------------------------------------------------- */
/* Login screen                                                                */
/* -------------------------------------------------------------------------- */

function renderGate() {
  return render(
    <LanguageProvider>
      <AuthProvider>
        <AuthGate>
          <div data-testid="app">APP</div>
        </AuthGate>
      </AuthProvider>
    </LanguageProvider>,
  );
}

describe("AuthGate", () => {
  it("shows the login screen when nobody is signed in", async () => {
    renderGate();
    expect(await screen.findByText("Open my khata")).toBeInTheDocument();
    expect(screen.queryByTestId("app")).not.toBeInTheDocument();
  });

  it("opens the sign-up tab with the language dropdown", async () => {
    renderGate();
    fireEvent.click(await screen.findByText("New shop? Create an account"));
    expect(await screen.findByText("App language")).toBeInTheDocument();
    const select = screen.getByLabelText("App language");
    expect(select).toHaveValue("en"); // hydrated browser choice
    expect(select.querySelectorAll("option")).toHaveLength(3);
  });

  it("blocks an invalid email before creating anything", async () => {
    renderGate();
    fireEvent.click(await screen.findByText("New shop? Create an account"));
    fireEvent.change(await screen.findByLabelText("Email"), {
      target: { value: "not-an-email" },
    });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "secret1" } });
    fireEvent.click(screen.getByRole("button", { name: "Create account & open khata" }));
    expect(await screen.findByText("Enter a valid email address.")).toBeInTheDocument();
    expect(screen.queryByTestId("app")).not.toBeInTheDocument();
  });

  it("creates an account in the chosen language and enters the app", async () => {
    renderGate();
    fireEvent.click(await screen.findByText("New shop? Create an account"));
    fireEvent.change(await screen.findByLabelText("Email"), {
      target: { value: "suresh@example.com" },
    });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "kirana1" } });
    fireEvent.change(screen.getByLabelText("App language"), { target: { value: "kn" } });
    fireEvent.click(screen.getByRole("button", { name: "Create account & open khata" }));

    expect(await screen.findByTestId("app")).toBeInTheDocument();
    // The account's language became the shop's language.
    expect(window.localStorage.getItem("dukaan-saathi-lang-v1")).toBe("kn");
    expect(localSession()?.user.email).toBe("suresh@example.com");
  });

  it("signs an existing account in", async () => {
    await localSignUp("kavita@example.com", "kohlipur", "en");
    renderGate();
    fireEvent.change(await screen.findByLabelText("Email"), {
      target: { value: "kavita@example.com" },
    });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "kohlipur" } });
    fireEvent.click(screen.getByRole("button", { name: "Open my khata" }));
    expect(await screen.findByTestId("app")).toBeInTheDocument();
  });

  it("shows a wrong-password error instead of the app", async () => {
    await localSignUp("kavita@example.com", "kohlipur", "en");
    renderGate();
    fireEvent.change(await screen.findByLabelText("Email"), {
      target: { value: "kavita@example.com" },
    });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "wrong-pass" } });
    fireEvent.click(screen.getByRole("button", { name: "Open my khata" }));
    expect(await screen.findByText("Email or password is wrong.")).toBeInTheDocument();
    expect(screen.queryByTestId("app")).not.toBeInTheDocument();
  });

  it("lets a returning browser straight back in", async () => {
    await enterLocalDemo();
    renderGate();
    expect(await screen.findByTestId("app")).toBeInTheDocument();
    expect(screen.queryByText("Open my khata")).not.toBeInTheDocument();
  });

  it("offers the one-tap demo shop only in local mode", async () => {
    renderGate();
    const demoButton = await screen.findByText("Continue with the demo shop");
    fireEvent.click(demoButton);
    expect(await screen.findByTestId("app")).toBeInTheDocument();
  });

  it("keeps the gate English even when the shop's language is Hindi", async () => {
    window.localStorage.setItem("dukaan-saathi-lang-v1", "hi");
    renderGate();
    expect(await screen.findByText("Open my khata")).toBeInTheDocument();
    expect(screen.getByText("Dukaan Saathi")).toBeInTheDocument();
    expect(screen.queryByText("मेरा खाता खोलें")).not.toBeInTheDocument();
    // The regional choice is still one tap away — and starts from the
    // shop's own language.
    fireEvent.click(screen.getByText("New shop? Create an account"));
    expect(screen.getByText("App language")).toBeInTheDocument();
    expect(screen.getByLabelText("App language")).toHaveValue("hi");
  });

  it("shows the splash in English while the session hydrates", () => {
    window.localStorage.setItem("dukaan-saathi-lang-v1", "hi");
    // A capabilities answer that never arrives keeps the gate on the splash.
    vi.stubGlobal("fetch", vi.fn().mockReturnValue(new Promise(() => {})));
    renderGate();
    expect(screen.getByText("Checking your account…")).toBeInTheDocument();
    expect(screen.queryByText("आपका खाता देख रहे हैं…")).not.toBeInTheDocument();
  });
});

describe("LoginScreen", () => {
  it("switches back to sign-in from the toggle link", async () => {
    render(
      <LanguageProvider>
        <AuthProvider>
          <LoginScreen />
        </AuthProvider>
      </LanguageProvider>,
    );
    fireEvent.click(await screen.findByText("New shop? Create an account"));
    expect(await screen.findByText("Create account")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Already have an account? Sign in"));
    expect(await screen.findByText("Open my khata")).toBeInTheDocument();
  });
});
