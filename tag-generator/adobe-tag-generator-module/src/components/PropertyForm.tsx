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
  TextArea,
  Content,
  Checkbox
} from '@adobe/react-spectrum';
import { createProperty, installDefaultExtensions, setupPropertyDefaults } from '../services/reactorService';
import { Property } from '../types/reactor';

interface PropertyFormProps {
  onPropertyCreated: (property: Property) => void;
}

const PropertyForm: React.FC<PropertyFormProps> = ({ onPropertyCreated }) => {
  // Pre-fill with the provided company ID
  const [name, setName] = useState<string>('Tag Starter Pack');
  const [companyId, setCompanyId] = useState<string>('COfa8db4815f454b2ea614915d1cff4830');
  const [domains, setDomains] = useState<string>('www.adobe.com');
  const [isDevelopment, setIsDevelopment] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [installingExtensions, setInstallingExtensions] = useState<boolean>(false);
  const [extensionStatus, setExtensionStatus] = useState<string | null>(null);
  const [setupStatus, setSetupStatus] = useState<string | null>(null);
  const [isSettingUp, setIsSettingUp] = useState<boolean>(false);

  useEffect(() => {
    // Log the current values for debugging
    console.log('Current form values:', { name, companyId, domains, isDevelopment });
  }, [name, companyId, domains, isDevelopment]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setExtensionStatus(null);
    setSetupStatus(null);

    try {
      console.log('Submitting form with values:', { name, companyId, domains, isDevelopment });
      
      // Parse domains from textarea (one per line)
      const domainArray = domains
        .split('\n')
        .map(domain => domain.trim())
        .filter(domain => domain.length > 0);

      // Update the createProperty call to include the development flag
      const property = await createProperty(companyId, name, 'web', domainArray, isDevelopment);
      console.log('Property created:', property);
      
      // Setup property defaults (host)
      try {
        setIsSettingUp(true);
        setSetupStatus('Setting up property infrastructure...');
        console.log('Setting up property defaults...');
        await setupPropertyDefaults(property.id);
        console.log('Property setup completed successfully');
        setSetupStatus('Property setup completed successfully! Host and environments created.');
      } catch (setupErr) {
        console.error('Error setting up property:', setupErr);
        setSetupStatus('Error setting up property. You may need to set it up manually.');
        // Continue even if property setup fails
      } finally {
        setIsSettingUp(false);
      }
      
      // Install default extensions for the newly created property
      try {
        setInstallingExtensions(true);
        setExtensionStatus('Installing default extensions...');
        console.log('Installing default extensions for the newly created property...');
        await installDefaultExtensions(property.id);
        console.log('Default extensions installed successfully');
        setExtensionStatus('Default extensions installed successfully!');
      } catch (extensionErr) {
        console.error('Error installing default extensions:', extensionErr);
        setExtensionStatus('Error installing default extensions. You may need to install them manually.');
        // Continue even if extension installation fails
      } finally {
        setInstallingExtensions(false);
      }
      
      onPropertyCreated(property);
    } catch (err: any) {
      console.error('Error creating property:', err);
      setError(err.response?.data?.errors?.[0]?.title || 'Failed to create property. Please check your inputs.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View padding="size-300" width="size-6000">
      <Heading level={2}>Create Adobe Tags Property</Heading>
      <Divider size="S" />
      <Content marginBottom="size-200">
        <Text>Create a new property in Adobe Tags to start setting up your implementation. A default Adobe Managed host will be automatically created for this property, along with Development, Staging, and Production environments.</Text>
      </Content>
      
      {error && (
        <Text marginY="size-100" UNSAFE_style={{ color: 'rgb(215, 55, 63)' }}>
          {error}
        </Text>
      )}
      
      {setupStatus && (
        <Flex direction="row" alignItems="center" marginY="size-100">
          <Text UNSAFE_style={{ color: setupStatus.includes('Error') ? 'rgb(215, 55, 63)' : 'rgb(38, 142, 108)' }}>
            {setupStatus}
          </Text>
          {isSettingUp && (
            <ProgressCircle size="S" isIndeterminate aria-label="Setting up property" marginStart="size-100" />
          )}
        </Flex>
      )}
      
      {extensionStatus && (
        <Flex direction="row" alignItems="center" marginY="size-100">
          <Text UNSAFE_style={{ color: extensionStatus.includes('Error') ? 'rgb(215, 55, 63)' : 'rgb(38, 142, 108)' }}>
            {extensionStatus}
          </Text>
          {installingExtensions && (
            <ProgressCircle size="S" isIndeterminate aria-label="Installing extensions" marginStart="size-100" />
          )}
        </Flex>
      )}
      
      <Form maxWidth="size-6000" onSubmit={handleSubmit}>
        <TextField
          label="Company ID"
          isRequired
          width="100%"
          value={companyId}
          onChange={setCompanyId}
          description="The ID of your Adobe company"
        />
        <TextField
          label="Property Name"
          isRequired
          width="100%"
          value={name}
          onChange={setName}
          description="A descriptive name for your property"
        />
        <TextArea
          label="Domains"
          width="100%"
          value={domains}
          onChange={setDomains}
          description="Enter domains for this property (one per line)"
        />
        <Checkbox
          isSelected={isDevelopment}
          onChange={setIsDevelopment}
          marginY="size-200"
        >
          Development Property
        </Checkbox>
        <Text marginBottom="size-200" UNSAFE_style={{ fontSize: '14px', color: 'rgb(107, 107, 107)' }}>
          Development properties are used for testing and development purposes. They are not intended for production use.
        </Text>

        <Flex marginTop="size-200" justifyContent="end">
          <Button
            variant="primary"
            type="submit"
            isDisabled={loading || !name || !companyId}
          >
            {loading ? (
              <Text>
                <ProgressCircle size="S" isIndeterminate aria-label="Creating property" /> Creating...
              </Text>
            ) : (
              "Create Property"
            )}
          </Button>
        </Flex>
      </Form>
    </View>
  );
};

export default PropertyForm; 