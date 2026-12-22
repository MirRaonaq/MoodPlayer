import { createPrivateKey, sign } from "node:crypto";

const TOKEN_TTL_SECONDS = 60 * 60 * 12;
const REFRESH_MARGIN_SECONDS = 60 * 30;

let cached: { token: string; expiresAt: number; fingerprint: string } | null = null;

export function getAppleMusicConfigError(): string | null {
  const { APPLE_MUSIC_TEAM_ID, APPLE_MUSIC_KEY_ID, APPLE_MUSIC_PRIVATE_KEY } = process.env;
  if (!APPLE_MUSIC_TEAM_ID || !APPLE_MUSIC_KEY_ID || !APPLE_MUSIC_PRIVATE_KEY) {
    return "Set APPLE_MUSIC_TEAM_ID, APPLE_MUSIC_KEY_ID and APPLE_MUSIC_PRIVATE_KEY to connect Apple Music.";
  }
  return null;
}

// Signs an ES256 MusicKit developer token with the server-only key from Apple Developer.
export function getAppleMusicDeveloperToken(now = Date.now()): string {
  const configError = getAppleMusicConfigError();
  if (configError) throw new Error(configError);

  const teamId = process.env.APPLE_MUSIC_TEAM_ID!;
  const keyId = process.env.APPLE_MUSIC_KEY_ID!;
  const privateKey = process.env.APPLE_MUSIC_PRIVATE_KEY!.replace(/\\n/g, "\n");
  const fingerprint = `${teamId}.${keyId}.${privateKey.length}`;
  const nowSeconds = Math.floor(now / 1000);

  if (
    cached &&
    cached.fingerprint === fingerprint &&
    cached.expiresAt - REFRESH_MARGIN_SECONDS > nowSeconds
  ) {
    return cached.token;
  }

  const expiresAt = nowSeconds + TOKEN_TTL_SECONDS;
  const header = base64url(JSON.stringify({ alg: "ES256", kid: keyId, typ: "JWT" }));
  const payload = base64url(JSON.stringify({ iss: teamId, iat: nowSeconds, exp: expiresAt }));
  const signingInput = `${header}.${payload}`;
  const signature = sign("sha256", Buffer.from(signingInput), {
    key: createPrivateKey(privateKey),
    dsaEncoding: "ieee-p1363",
  }).toString("base64url");

  const token = `${signingInput}.${signature}`;
  cached = { token, expiresAt, fingerprint };
  return token;
}

function base64url(value: string): string {
  return Buffer.from(value).toString("base64url");
}
