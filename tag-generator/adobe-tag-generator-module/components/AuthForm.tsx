import React, { useState } from 'react';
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
  Content
} from '@adobe/react-spectrum';
import { AuthCredentials } from '../types/auth';
import { storeAuthToken } from '../services/authService';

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

  const handleInputChange = (name: keyof typeof credentials, value: string) => {
    setCredentials(prev => ({
      ...prev,
      [name]: value
    }));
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
    </View>
  );
};

export default AuthForm; 