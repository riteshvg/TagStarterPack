import React from 'react';
import { Flex, View, Heading, Divider, Content, Text } from '@adobe/react-spectrum';
import AuthForm from '../components/AuthForm';
import { useNavigate } from 'react-router-dom';

const AuthPage: React.FC = () => {
  const navigate = useNavigate();

  const handleAuthSuccess = () => {
    navigate('/property');
  };

  return (
    <View padding="size-400">
      <Heading level={1}>Adobe Tag Generator</Heading>
      <Divider size="M" />
      
      <Content marginY="size-300">
        <Text>
          Welcome to the Adobe Tag Generator. This tool helps you set up Adobe Tags in Adobe Data Collection
          by creating a starter pack with basic components required for your implementation.
        </Text>
      </Content>
      
      <Flex direction="column" alignItems="center" marginTop="size-400">
        <AuthForm onAuthSuccess={handleAuthSuccess} />
      </Flex>
    </View>
  );
};

export default AuthPage; 