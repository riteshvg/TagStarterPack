import React from 'react';
import { Flex, View, Heading, Divider, Content, Text } from '@adobe/react-spectrum';
import PropertyForm from '../components/PropertyForm';
import { useNavigate } from 'react-router-dom';
import { Property } from '../types/reactor';

const PropertyPage: React.FC = () => {
  const navigate = useNavigate();

  const handlePropertyCreated = (newProperty: Property) => {
    navigate(`/extensions?newPropertyId=${newProperty.id}`);
  };

  return (
    <View padding="size-400">
      <Heading level={1}>Create Adobe Tags Property</Heading>
      <Divider size="M" />
      
      <Content marginY="size-300">
        <Text>
          Create a new property in Adobe Tags to start setting up your implementation.
          A property is a container that houses the extensions, rules, data elements, and libraries needed for your implementation.
          An Adobe Managed Akamai host will be automatically created when you create a new property.
          Additionally, Development, Staging, and Production environments will be created for immediate use.
        </Text>
      </Content>
      
      <Flex direction="column" alignItems="center" marginTop="size-400">
        <PropertyForm onPropertyCreated={handlePropertyCreated} />
      </Flex>
    </View>
  );
};

export default PropertyPage; 