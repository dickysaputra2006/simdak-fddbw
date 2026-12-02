import { google } from "googleapis";

export interface GoogleOAuthClientParams {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

export function buildGoogleOAuthUrl(params: GoogleOAuthClientParams & { state: string }): string {
  const oauth2 = new google.auth.OAuth2(params.clientId, params.clientSecret, params.redirectUri);
  return oauth2.generateAuthUrl({
    access_type: "online",
    scope: ["openid", "email", "profile"],
    state: params.state,
    prompt: "select_account",
  });
}

export async function exchangeGoogleCodeForEmail(
  params: GoogleOAuthClientParams & { code: string },
): Promise<string> {
  const oauth2 = new google.auth.OAuth2(params.clientId, params.clientSecret, params.redirectUri);
  const { tokens } = await oauth2.getToken(params.code);
  oauth2.setCredentials(tokens);

  const oauth2Api = google.oauth2({ version: "v2", auth: oauth2 });
  const userInfo = await oauth2Api.userinfo.get();
  return userInfo.data.email ?? "";
}
