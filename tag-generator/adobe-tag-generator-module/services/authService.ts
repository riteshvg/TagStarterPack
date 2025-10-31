import axios from 'axios';
import { AuthCredentials, AuthResponse } from '../types/auth';

// Using proxy server to avoid CORS issues
const AUTH_TOKEN_URL = '/auth/token';

export const getAccessToken = async (credentials: AuthCredentials): Promise<AuthResponse> => {
  try {
    const response = await axios.post(
      AUTH_TOKEN_URL,
      {
        client_id: credentials.client_id,
        client_secret: credentials.client_secret,
        grant_type: 'client_credentials',
        scope: 'openid,AdobeID,read_organizations,additional_info.projectedProductContext,additional_info.job_function'
      }
    );
    
    return response.data;
  } catch (error) {
    console.error('Authentication error:', error);
    throw error;
  }
};

// Store auth token and additional required headers
export const storeAuthToken = (token: string, apiKey?: string, orgId?: string): void => {
  if (token) {
    localStorage.setItem('adobe_access_token', token);
  }
  
  if (apiKey) {
    localStorage.setItem('adobe_api_key', apiKey);
  }
  
  if (orgId) {
    localStorage.setItem('adobe_org_id', orgId);
    console.log('Authentication credentials stored successfully');
  }
};

export const getStoredAuthToken = (): string | null => {
  const token = localStorage.getItem('adobe_access_token');
  return token;
};

export const getStoredApiKey = (): string | null => {
  const apiKey = localStorage.getItem('adobe_api_key');
  return apiKey;
};

export const getStoredOrgId = (): string | null => {
  const orgId = localStorage.getItem('adobe_org_id');
  return orgId;
};

export const clearAuthToken = (): void => {
  localStorage.removeItem('adobe_access_token');
  localStorage.removeItem('adobe_api_key');
  localStorage.removeItem('adobe_org_id');
}; 