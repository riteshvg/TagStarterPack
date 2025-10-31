export interface AuthCredentials {
  client_id: string;
  client_secret: string;
  organization_id: string;
  api_key?: string;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
}

export interface AuthState {
  isAuthenticated: boolean;
  accessToken: string | null;
  apiKey: string | null;
  orgId: string | null;
  error: string | null;
  loading: boolean;
} 