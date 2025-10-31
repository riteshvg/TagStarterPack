import React, { useState, useEffect } from 'react';
import {
  Form,
  TextField,
  Button,
  Flex,
  Heading,
  View,
  Text,
  ProgressCircle,
  Divider,
  Content,
  Well
} from '@adobe/react-spectrum';
import { AuthCredentials } from '../types/auth';
import { storeAuthToken, getStoredAuthToken, getStoredApiKey, getStoredOrgId } from '../services/authService';
import { validateReactorCredentials } from '../services/reactorService';

interface AuthFormProps {
  onAuthSuccess: () => void;
}

const AuthForm: React.FC<AuthFormProps> = ({ onAuthSuccess }) => {
  const [credentials, setCredentials] = useState<{
    access_token: string;
    api_key: string;
    organization_id: string;
  }>({
    access_token: '',
    api_key: '',
    organization_id: ''
  });
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  
  // State for retrieving stored credentials
  const [storedCredentials, setStoredCredentials] = useState<{
    access_token: string | null;
    api_key: string | null;
    organization_id: string | null;
  } | null>(null);
  const [showCredentials, setShowCredentials] = useState<boolean>(false);
  const [showStoredCredentials, setShowStoredCredentials] = useState<boolean>(false);

  // Load stored credentials on mount
  useEffect(() => {
    const loadStoredCredentials = () => {
      const token = getStoredAuthToken();
      const apiKey = getStoredApiKey();
      const orgId = getStoredOrgId();
      
      if (token || apiKey || orgId) {
        setStoredCredentials({
          access_token: token,
          api_key: apiKey,
          organization_id: orgId
        });
      }
    };
    
    loadStoredCredentials();
  }, []);

  const handleInputChange = (name: keyof typeof credentials, value: string) => {
    setCredentials(prev => ({
      ...prev,
      [name]: value
    }));
  };

  // Retrieve stored credentials
  const handleRetrieveCredentials = () => {
    const token = getStoredAuthToken();
    const apiKey = getStoredApiKey();
    const orgId = getStoredOrgId();
    
    if (token || apiKey || orgId) {
      setStoredCredentials({
        access_token: token,
        api_key: apiKey,
        organization_id: orgId
      });
      setShowStoredCredentials(true);
    } else {
      setStoredCredentials(null);
      setError('No stored credentials found.');
    }
  };

  // Populate form with stored credentials
  const handleUseStoredCredentials = () => {
    if (storedCredentials) {
      setCredentials({
        access_token: storedCredentials.access_token || '',
        api_key: storedCredentials.api_key || '',
        organization_id: storedCredentials.organization_id || ''
      });
      setShowStoredCredentials(false);
    }
  };

  // Mask sensitive values
  const maskValue = (value: string | null, show: boolean): string => {
    if (!value) return 'Not set';
    if (show) return value;
    if (value.length <= 8) return '••••••••';
    return value.substring(0, 4) + '••••••••' + value.substring(value.length - 4);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      // Validate inputs
      if (!credentials.access_token || !credentials.api_key || !credentials.organization_id) {
        throw new Error('All fields are required');
      }
      
      // Store the credentials directly
      storeAuthToken(
        credentials.access_token, 
        credentials.api_key, 
        credentials.organization_id
      );

      // Validate with a lightweight API call
      const validation = await validateReactorCredentials();
      if (!validation.ok) {
        // Clear stored creds on failure to avoid stale state
        setError(validation.reason || 'Credentials validation failed. Please verify your API key, token, and org id.');
        return;
      }

      // Refresh stored credentials display after successful storage
      setStoredCredentials({
        access_token: credentials.access_token,
        api_key: credentials.api_key,
        organization_id: credentials.organization_id
      });

      onAuthSuccess();
    } catch (err: any) {
      setError(err.message || 'Authentication failed. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View padding="size-300" width="size-6000">
      <Heading level={2}>Adobe Reactor API Authentication</Heading>
      <Divider size="S" />
      <Content>
        <Text>Enter your Adobe Reactor API credentials to authenticate.</Text>
        <Text marginTop="size-100">
          You need to provide the Access Token, API Key, and Organization ID as shown in the API documentation.
        </Text>
      </Content>
      
      {error && (
        <Text marginY="size-100" UNSAFE_style={{ color: 'rgb(215, 55, 63)' }}>
          {error}
        </Text>
      )}
      
      <Form maxWidth="size-6000" marginTop="size-200" onSubmit={handleSubmit}>
        <TextField
          label="Access Token"
          isRequired
          width="100%"
          value={credentials.access_token}
          onChange={(value) => handleInputChange('access_token', value)}
          description="The Bearer token for authorization"
        />
        <TextField
          label="API Key"
          isRequired
          width="100%"
          value={credentials.api_key}
          onChange={(value) => handleInputChange('api_key', value)}
          description="The x-api-key header value"
        />
        <TextField
          label="Organization ID"
          isRequired
          width="100%"
          value={credentials.organization_id || ''}
          onChange={(value) => handleInputChange('organization_id', value)}
          description="Your Adobe Organization ID (x-gw-ims-org-id header value)"
        />

        <Flex marginTop="size-200" justifyContent="end">
          <Button
            variant="primary"
            type="submit"
            isDisabled={loading || !credentials.access_token || !credentials.api_key || !credentials.organization_id}
          >
            {loading ? <ProgressCircle size="S" isIndeterminate aria-label="Loading" /> : "Authenticate"}
          </Button>
        </Flex>
      </Form>

      <Divider size="S" marginY="size-300" />
      
      <View>
        <Heading level={3}>Retrieve Stored Credentials</Heading>
        <Text marginBottom="size-200" UNSAFE_style={{ fontSize: '14px', color: 'rgb(107, 107, 107)' }}>
          View the last saved API credentials from your browser's storage.
        </Text>
        
        <Flex direction="row" gap="size-100" marginBottom="size-200">
          <Button
            variant="secondary"
            onPress={handleRetrieveCredentials}
          >
            Retrieve Stored Credentials
          </Button>
        </Flex>

        {storedCredentials && showStoredCredentials && (
          <Well marginBottom="size-200">
            <Flex direction="column" gap="size-150">
              <Flex direction="row" alignItems="center" justifyContent="space-between" marginBottom="size-100">
                <Heading level={4}>Stored Credentials</Heading>
                <Flex direction="row" gap="size-100">
                  <Button
                    variant="secondary"
                    onPress={() => setShowCredentials(!showCredentials)}
                  >
                    {showCredentials ? 'Hide' : 'Show'} Values
                  </Button>
                  <Button
                    variant="primary"
                    onPress={handleUseStoredCredentials}
                  >
                    Use These Credentials
                  </Button>
                </Flex>
              </Flex>

              <View padding="size-150" backgroundColor="gray-50" borderRadius="regular">
                <Flex direction="column" gap="size-100">
                  <Flex direction="column" gap="size-50">
                    <Text UNSAFE_style={{ fontWeight: 'bold', fontSize: '14px' }}>Access Token:</Text>
                    <Text UNSAFE_style={{ 
                      fontFamily: 'monospace', 
                      fontSize: '12px',
                      wordBreak: 'break-all',
                      padding: '8px',
                      backgroundColor: 'white',
                      borderRadius: '4px',
                      border: '1px solid var(--spectrum-global-color-gray-300)'
                    }}>
                      {maskValue(storedCredentials.access_token, showCredentials)}
                    </Text>
                  </Flex>

                  <Flex direction="column" gap="size-50">
                    <Text UNSAFE_style={{ fontWeight: 'bold', fontSize: '14px' }}>API Key:</Text>
                    <Text UNSAFE_style={{ 
                      fontFamily: 'monospace', 
                      fontSize: '12px',
                      wordBreak: 'break-all',
                      padding: '8px',
                      backgroundColor: 'white',
                      borderRadius: '4px',
                      border: '1px solid var(--spectrum-global-color-gray-300)'
                    }}>
                      {maskValue(storedCredentials.api_key, showCredentials)}
                    </Text>
                  </Flex>

                  <Flex direction="column" gap="size-50">
                    <Text UNSAFE_style={{ fontWeight: 'bold', fontSize: '14px' }}>Organization ID:</Text>
                    <Text UNSAFE_style={{ 
                      fontFamily: 'monospace', 
                      fontSize: '12px',
                      wordBreak: 'break-all',
                      padding: '8px',
                      backgroundColor: 'white',
                      borderRadius: '4px',
                      border: '1px solid var(--spectrum-global-color-gray-300)'
                    }}>
                      {maskValue(storedCredentials.organization_id, showCredentials)}
                    </Text>
                  </Flex>
                </Flex>
              </View>
            </Flex>
          </Well>
        )}
      </View>
    </View>
  );
};

export default AuthForm; 