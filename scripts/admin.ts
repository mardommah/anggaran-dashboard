import { createInterface } from "node:readline";

const mode = process.argv[2];
if (!["init", "password", "email"].includes(mode))
  throw new Error("Gunakan init, password, atau email");
const base = process.env.APP_URL || "http://localhost:8787";
const rl = createInterface({
  input: process.stdin,
  output: process.stdout,
  terminal: true,
});
let hidden = false;
const writer = rl as unknown as { _writeToOutput: (text: string) => void };
const original = writer._writeToOutput.bind(rl);
writer._writeToOutput = (value: string) => {
  if (!hidden || value === "\n" || value === "\r\n") original(value);
};
function ask(label: string, secret = false): Promise<string> {
  if (secret) original(label);
  hidden = secret;
  return new Promise((resolve) =>
    rl.question(secret ? "" : label, (answer) => {
      hidden = false;
      if (secret) original("\n");
      resolve(answer);
    }),
  );
}
const valid = (value: string) =>
  value.length >= 8 &&
  /[A-Za-z]/.test(value) &&
  /\d/.test(value) &&
  /[^A-Za-z\d\s]/.test(value);
async function responseError(response: Response, fallback: string) {
  const body = await response.json().catch(() => null) as { error?: unknown } | null;
  return typeof body?.error === "string" ? body.error : `${fallback} (HTTP ${response.status})`;
}
try {
  const email =
    (await ask(mode === "init" ? "Email admin [admin@anggaran.local]: " : "Email admin saat ini: ")).trim() ||
    (mode === "init" ? "admin@anggaran.local" : "");
  if (!email) throw new Error("Email admin saat ini wajib diisi");
  let cookie = "",
    current = "";
  if (mode !== "init") {
    current = await ask("Kata sandi saat ini: ", true);
    const login = await fetch(base + "/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password: current }),
    });
    if (!login.ok) throw new Error(await responseError(login, "Login gagal"));
    cookie = login.headers.get("set-cookie")?.split(";")[0] || "";
    if (!cookie) throw new Error("Sesi login tidak tersedia");
  }
  if (mode === "email") {
    const newEmail = (await ask("Email admin baru: ")).trim().toLowerCase();
    const response = await fetch(base + "/api/change-email", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({ email: newEmail, current }),
    });
    if (!response.ok)
      throw new Error(await responseError(response, "Permintaan gagal"));
    process.stdout.write("Email admin diganti; semua sesi dicabut.\n");
  } else {
    const password = await ask(
      "Kata sandi baru (min. 8; huruf, angka, simbol): ",
      true,
    );
    if (!valid(password)) throw new Error("Kata sandi tidak memenuhi aturan");
    const confirm = await ask("Ulangi kata sandi baru: ", true);
    if (password !== confirm) throw new Error("Kata sandi tidak cocok");
    const key = mode === "init" ? await ask("ADMIN_SETUP_KEY: ", true) : "";
    const response = await fetch(
      base + (mode === "init" ? "/api/setup" : "/api/change-password"),
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(key ? { "x-setup-key": key } : {}),
          ...(cookie ? { Cookie: cookie } : {}),
        },
        body: JSON.stringify(
          mode === "init"
            ? { email, name: "Admin Utama", password }
            : { current, password },
        ),
      },
    );
    if (!response.ok)
      throw new Error(await responseError(response, "Permintaan gagal"));
    process.stdout.write(
      mode === "init"
        ? "Admin awal dibuat.\n"
        : "Kata sandi diganti; semua sesi dicabut.\n",
    );
  }
} catch (error) {
  process.stderr.write(
    `${error instanceof Error ? error.message : String(error)}\n`,
  );
  process.exitCode = 1;
} finally {
  rl.close();
}
