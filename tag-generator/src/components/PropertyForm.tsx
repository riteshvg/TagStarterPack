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
  Checkbox,
  Picker,
  Item,
  Well,
  RadioGroup,
  Radio
} from '@adobe/react-spectrum';
import { createProperty, installDefaultExtensions, setupPropertyDefaults, getCompanies, createDataElements, DEFAULT_ACDL_DATA_ELEMENTS, STANDARD_ACDL_DATA_ELEMENTS, DataElementConfig, createGlobalPageLoadRule, createAndBuildLibrary, getAllPropertyResources, LibraryResourceIds } from '../services/reactorService';
import { Property } from '../types/reactor';

interface Company {
  id: string;
  attributes: {
    name: string;
  };
  type: string;
}

interface PropertyFormProps {
  onPropertyCreated: (property: Property) => void;
}

const PropertyForm: React.FC<PropertyFormProps> = ({ onPropertyCreated }) => {
  // Pre-fill with default values
  const [name, setName] = useState<string>('Tag Starter Pack');
  const [companyId, setCompanyId] = useState<string>('');
  const [domains, setDomains] = useState<string>('www.adobe.com');
  const [isDevelopment, setIsDevelopment] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  // New fields for default extensions configuration
  const [edgeConfigId, setEdgeConfigId] = useState<string>('');
  const [sandbox, setSandbox] = useState<string>('');
  const [dataLayerName, setDataLayerName] = useState<string>('');
  const [installingExtensions, setInstallingExtensions] = useState<boolean>(false);
  const [extensionStatus, setExtensionStatus] = useState<string | null>(null);
  const [setupStatus, setSetupStatus] = useState<string | null>(null);
  const [isSettingUp, setIsSettingUp] = useState<boolean>(false);
  
  // Data element installation state
  const [installingDataElements, setInstallingDataElements] = useState<boolean>(false);
  const [dataElementStatus, setDataElementStatus] = useState<string | null>(null);
  
  // Data element selection state
  const [installDataElements, setInstallDataElements] = useState<boolean>(true);
  const [useDefaultDataElements, setUseDefaultDataElements] = useState<boolean>(true);
  const [selectedDataElements, setSelectedDataElements] = useState<Set<string>>(new Set());
  
  // Rule creation state
  const [creatingRule, setCreatingRule] = useState<boolean>(false);
  const [ruleStatus, setRuleStatus] = useState<string | null>(null);
  const [ruleEventKey, setRuleEventKey] = useState<string>('pageView');
  
  // Library creation state
  const [creatingLibrary, setCreatingLibrary] = useState<boolean>(false);
  const [libraryStatus, setLibraryStatus] = useState<string | null>(null);
  const [buildLibraryAutomatically, setBuildLibraryAutomatically] = useState<boolean>(true);
  
  // Company fetching state
  const [companies, setCompanies] = useState<Company[]>([]);
  const [loadingCompanies, setLoadingCompanies] = useState<boolean>(true);

  // Fetch companies on mount
  useEffect(() => {
    const fetchCompanies = async () => {
      try {
        setLoadingCompanies(true);
        setError(null);
        const response = await getCompanies();
        const companiesData = response.data || [];
        setCompanies(companiesData);
        
        // Auto-select the first company if available
        if (companiesData.length > 0 && !companyId) {
          setCompanyId(companiesData[0].id);
        }
      } catch (err: any) {
        console.error('Error fetching companies:', err);
        setError(err.message || 'Failed to load companies');
      } finally {
        setLoadingCompanies(false);
      }
    };

    fetchCompanies();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    // Log the current values for debugging
    console.log('Current form values:', { name, companyId, domains, isDevelopment });
  }, [name, companyId, domains, isDevelopment]);

  // Handler for toggling individual data element selection
  const handleToggleDataElement = (dataElementName: string) => {
    setSelectedDataElements(prev => {
      const newSet = new Set(prev);
      if (newSet.has(dataElementName)) {
        newSet.delete(dataElementName);
      } else {
        newSet.add(dataElementName);
      }
      return newSet;
    });
  };

  // Handler for selecting/deselecting all standard data elements
  const handleSelectAllDataElements = (selectAll: boolean) => {
    if (selectAll) {
      setSelectedDataElements(new Set(STANDARD_ACDL_DATA_ELEMENTS.map(de => de.name)));
    } else {
      setSelectedDataElements(new Set());
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setExtensionStatus(null);
    setSetupStatus(null);
    setDataElementStatus(null);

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
        setExtensionStatus('Installing default extensions (if parameters provided)...');
        console.log('Installing default extensions for the newly created property with provided params...');
        await installDefaultExtensions(property.id, {
          edgeConfigId: edgeConfigId || undefined,
          dataLayerName: dataLayerName || undefined,
          sandbox: sandbox || undefined
        });
        console.log('Default extensions installed successfully');
        setExtensionStatus('Default extensions installed successfully!');
      } catch (extensionErr) {
        console.error('Error installing default extensions:', extensionErr);
        setExtensionStatus('Error installing default extensions. You may need to install them manually.');
        // Continue even if extension installation fails
      } finally {
        setInstallingExtensions(false);
      }
      
      // Install selected data elements for the newly created property
      if (installDataElements) {
        try {
          setInstallingDataElements(true);
          
          // Determine which data elements to install
          let dataElementsToInstall: DataElementConfig[] = [];
          
          if (useDefaultDataElements) {
            // Use the default 7 essential data elements
            dataElementsToInstall = [...DEFAULT_ACDL_DATA_ELEMENTS];
          } else if (selectedDataElements.size > 0) {
            // Use selected data elements from the standard set
            dataElementsToInstall = STANDARD_ACDL_DATA_ELEMENTS.filter(de => 
              selectedDataElements.has(de.name)
            );
          }
          
          if (dataElementsToInstall.length > 0) {
            setDataElementStatus(`Installing ${dataElementsToInstall.length} data elements...`);
            console.log(`Installing ${dataElementsToInstall.length} data elements for property ${property.id}...`);
            const result = await createDataElements(property.id, dataElementsToInstall);
            console.log('Data elements installation result:', result);
            
            if (result.created.length > 0) {
              setDataElementStatus(`Successfully created ${result.created.length} of ${result.total} data elements.${result.failed.length > 0 ? ` ${result.failed.length} failed.` : ''}`);
            } else {
              setDataElementStatus('No data elements were created. ACDL extension may not be installed.');
            }
          } else {
            setDataElementStatus('No data elements selected for installation.');
          }
        } catch (dataElementErr) {
          console.error('Error installing data elements:', dataElementErr);
          setDataElementStatus('Error installing data elements. You may need to install them manually.');
          // Continue even if data element installation fails
        } finally {
          setInstallingDataElements(false);
        }
      }
      
      // Create Global Page Load Rule after data elements are created
      let createdRuleId: string | null = null;
      try {
        setCreatingRule(true);
        setRuleStatus('Creating Global Page Load rule...');
        console.log('Creating Global Page Load rule for property:', property.id);
        console.log('Using event key:', ruleEventKey || 'pageView');
        
        // Validate event key
        const eventKey = ruleEventKey.trim() || 'pageView';
        if (!eventKey) {
          throw new Error('Event Key is required and cannot be empty');
        }
        
        const rule = await createGlobalPageLoadRule(property.id, 'Global - Page Load', {
          eventKey: eventKey,
          method: 'specificEvent',
          scope: 'all'
        });
        console.log('Rule created successfully:', rule);
        createdRuleId = rule.rule.id;
        setRuleStatus(`Successfully created rule "${rule.rule.attributes.name}" with event key "${eventKey}"`);
      } catch (ruleErr: any) {
        console.error('Error creating rule:', ruleErr);
        setRuleStatus(`Error creating rule: ${ruleErr.message || 'Unknown error'}. You may need to create it manually.`);
        // Continue even if rule creation fails
      } finally {
        setCreatingRule(false);
      }
      
      // Create and build library automatically if enabled
      if (buildLibraryAutomatically) {
        try {
          setCreatingLibrary(true);
          setLibraryStatus('Waiting for resources to be available and extensions to be revised...');
          console.log('Starting library creation and build process...');
          
          // Wait for all resources to be fully saved and extensions to be automatically revised
          // Extensions need to be revised before they can be added to a library
          // This typically happens automatically within a few seconds after installation
          await new Promise(resolve => setTimeout(resolve, 5000));
          
          // Collect all resources from the property with retry logic
          setLibraryStatus('Collecting resources and creating library...');
          let resourceIds: LibraryResourceIds | undefined;
          let retries = 3;
          while (retries > 0) {
            resourceIds = await getAllPropertyResources(property.id);
            console.log(`Collected resources (attempt ${4 - retries}):`, resourceIds);
            
            const totalResources = (resourceIds.extensions?.length || 0) + 
                                  (resourceIds.dataElements?.length || 0) + 
                                  (resourceIds.rules?.length || 0);
            
            // If we have resources, proceed. Otherwise wait and retry
            if (totalResources > 0 || retries === 1) {
              break;
            }
            
            console.log(`No resources found yet, waiting before retry (${retries} attempts remaining)...`);
            await new Promise(resolve => setTimeout(resolve, 2000));
            retries--;
          }
          
          console.log('Final collected resources:', resourceIds);
          
          // Ensure we have resourceIds before proceeding
          if (!resourceIds) {
            throw new Error('Failed to collect resources for library. Please try again.');
          }
          
          // Create library name with timestamp
          const libraryName = `Initial Library - ${new Date().toISOString().split('T')[0]}`;
          
          setLibraryStatus('Creating library and adding resources...');
          const libraryResult = await createAndBuildLibrary(property.id, resourceIds, libraryName);
          
          console.log('Library created and built successfully:', libraryResult);
          setLibraryStatus(
            `Successfully created library "${libraryResult.library.attributes.name}" ` +
            `and built it (Build ID: ${libraryResult.build.id}, Status: ${libraryResult.build.attributes.status})`
          );
        } catch (libraryErr: any) {
          console.error('Error creating library:', libraryErr);
          setLibraryStatus(`Error creating library: ${libraryErr.message || 'Unknown error'}. You may need to create it manually.`);
          // Continue even if library creation fails
        } finally {
          setCreatingLibrary(false);
        }
      }
      
      onPropertyCreated(property);
    } catch (err: any) {
      console.error('Error creating property:', err);
      const errorMessage = err?.message || err.response?.data?.errors?.[0]?.title || err.response?.data?.errors?.[0]?.detail || 'Failed to create property. Please check your inputs.';
      setError(errorMessage);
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
      
      {dataElementStatus && (
        <Flex direction="row" alignItems="center" marginY="size-100">
          <Text UNSAFE_style={{ color: dataElementStatus.includes('Error') || dataElementStatus.includes('failed') ? 'rgb(215, 55, 63)' : 'rgb(38, 142, 108)' }}>
            {dataElementStatus}
          </Text>
          {installingDataElements && (
            <ProgressCircle size="S" isIndeterminate aria-label="Installing data elements" marginStart="size-100" />
          )}
        </Flex>
      )}
      
      {ruleStatus && (
        <Flex direction="row" alignItems="center" marginY="size-100">
          <Text UNSAFE_style={{ color: ruleStatus.includes('Error') || ruleStatus.includes('error') ? 'rgb(215, 55, 63)' : 'rgb(38, 142, 108)' }}>
            Rule: {ruleStatus}
          </Text>
          {creatingRule && (
            <ProgressCircle size="S" isIndeterminate aria-label="Creating rule" marginStart="size-100" />
          )}
        </Flex>
      )}
      
      {libraryStatus && (
        <Flex direction="row" alignItems="center" marginY="size-100">
          <Text UNSAFE_style={{ color: libraryStatus.includes('Error') || libraryStatus.includes('error') ? 'rgb(215, 55, 63)' : 'rgb(38, 142, 108)' }}>
            Library: {libraryStatus}
          </Text>
          {creatingLibrary && (
            <ProgressCircle size="S" isIndeterminate aria-label="Creating library" marginStart="size-100" />
          )}
        </Flex>
      )}
      
      <Form maxWidth="size-6000" onSubmit={handleSubmit}>
        {loadingCompanies ? (
          <Flex direction="row" alignItems="center" gap="size-100" marginBottom="size-200">
            <ProgressCircle size="S" isIndeterminate aria-label="Loading companies" />
            <Text>Loading companies...</Text>
          </Flex>
        ) : (
          <Picker
            label="Company"
            isRequired
            width="100%"
            selectedKey={companyId}
            onSelectionChange={(key) => setCompanyId(key as string)}
            items={companies}
            isDisabled={loadingCompanies || companies.length === 0}
            description={companies.length === 0 ? "No companies available" : "Select your Adobe company"}
          >
            {(item) => (
              <Item key={item.id}>
                {item.attributes.name} ({item.id})
              </Item>
            )}
          </Picker>
        )}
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
        <Divider size="S" marginY="size-200" />
        <Heading level={3}>Optional: Default Extensions Configuration</Heading>
        <Text UNSAFE_style={{ fontSize: '14px', color: 'rgb(107, 107, 107)' }}>
          Provide these to auto-install AEP Web SDK and Adobe Client Data Layer. If left empty, only Core will be present.
        </Text>
        <TextField
          label="Web SDK Datastream (Edge Config) ID"
          width="100%"
          value={edgeConfigId}
          onChange={setEdgeConfigId}
          placeholder="e.g. 1234abcd5678efgh"
          description="Datastream (Edge Configuration) ID for AEP Web SDK"
        />
        <TextField
          label="Web SDK Sandbox"
          width="100%"
          value={sandbox}
          onChange={setSandbox}
          placeholder="e.g. prod"
          description="Optional. Sandbox for Web SDK settings"
        />
        <TextField
          label="Adobe Data Layer Name"
          width="100%"
          value={dataLayerName}
          onChange={setDataLayerName}
          placeholder="adobeDataLayer"
          description="Provide to auto-install Adobe Client Data Layer"
        />
        
        <Divider size="S" marginY="size-300" />
        <Heading level={4}>Data Elements Configuration</Heading>
        <Text UNSAFE_style={{ fontSize: '14px', color: 'rgb(107, 107, 107)' }} marginBottom="size-200">
          Select which data elements to automatically create when the property is set up.
        </Text>
        
        <Checkbox
          isSelected={installDataElements}
          onChange={setInstallDataElements}
          marginBottom="size-200"
        >
          Install data elements automatically
        </Checkbox>
        
        <View marginStart="size-300" marginBottom="size-200">
          {installDataElements && (
            <>
              <RadioGroup
                value={useDefaultDataElements ? 'default' : 'custom'}
                onChange={(value) => {
                  setUseDefaultDataElements(value === 'default');
                  if (value === 'default') {
                    setSelectedDataElements(new Set());
                  }
                }}
                marginBottom="size-200"
              >
                <Radio value="default">
                  Use Default Set ({DEFAULT_ACDL_DATA_ELEMENTS.length} essential data elements)
                </Radio>
                <Radio value="custom">
                  Custom Selection ({selectedDataElements.size} selected)
                </Radio>
              </RadioGroup>
              
              {!useDefaultDataElements && (
              <Well marginTop="size-200">
                <Flex direction="column" gap="size-100">
                  <Flex direction="row" alignItems="center" justifyContent="space-between" marginBottom="size-100">
                    <Text>
                      <strong>Select data elements ({selectedDataElements.size} of {STANDARD_ACDL_DATA_ELEMENTS.length})</strong>
                    </Text>
                    <Flex gap="size-100">
                      <Button
                        variant="secondary"
                        onPress={() => handleSelectAllDataElements(true)}
                        isDisabled={selectedDataElements.size === STANDARD_ACDL_DATA_ELEMENTS.length}
                      >
                        Select All
                      </Button>
                      <Button
                        variant="secondary"
                        onPress={() => handleSelectAllDataElements(false)}
                        isDisabled={selectedDataElements.size === 0}
                      >
                        Deselect All
                      </Button>
                    </Flex>
                  </Flex>
                  
                  <div style={{ 
                    maxHeight: '300px',
                    overflowY: 'auto',
                    border: '1px solid var(--spectrum-global-color-gray-300)',
                    borderRadius: '4px',
                    padding: '10px'
                  }}>
                    {/* Group data elements by category */}
                    {[
                      { name: 'Page Information', filter: (de: DataElementConfig) => de.path?.startsWith('page.') || de.name.includes('Page') },
                      { name: 'User Information', filter: (de: DataElementConfig) => de.path?.startsWith('user.') || de.name.includes('User') },
                      { name: 'Product Information', filter: (de: DataElementConfig) => de.path?.startsWith('product.') || de.name.includes('Product') },
                      { name: 'Event Information', filter: (de: DataElementConfig) => de.path?.startsWith('event.') || de.name.includes('Event') },
                      { name: 'Component Information', filter: (de: DataElementConfig) => de.path?.startsWith('component.') || de.name.includes('Component') },
                      { name: 'Special Data Elements', filter: (de: DataElementConfig) => !de.path || de.path === '' || de.type === 'size' || de.name.includes('Complete') || de.name.includes('Size') }
                    ].map(category => {
                      const categoryElements = STANDARD_ACDL_DATA_ELEMENTS.filter(category.filter);
                      
                      if (categoryElements.length === 0) return null;
                      
                      return (
                        <View key={category.name} marginBottom="size-200">
                          <Heading level={4} marginBottom="size-100">{category.name}</Heading>
                          <Flex direction="column" gap="size-50">
                            {categoryElements.map((de) => (
                              <Checkbox
                                key={de.name}
                                isSelected={selectedDataElements.has(de.name)}
                                onChange={() => handleToggleDataElement(de.name)}
                              >
                                <Flex direction="column" gap="size-25">
                                  <Text>{de.name}</Text>
                                  {de.description && (
                                    <Text UNSAFE_style={{ fontSize: '12px', color: 'rgb(107, 107, 107)' }}>
                                      {de.description}
                                    </Text>
                                  )}
                                </Flex>
                              </Checkbox>
                            ))}
                          </Flex>
                        </View>
                      );
                    })}
                  </div>
                </Flex>
              </Well>
              )}
            </>
          )}
        </View>
        
        {/* Rule Configuration Section */}
        <Heading level={3} marginTop="size-400">Rule Configuration</Heading>
        <Text UNSAFE_style={{ fontSize: '14px', color: 'rgb(107, 107, 107)' }} marginBottom="size-200">
          Configure the Global Page Load rule that will be created after data elements are installed.
        </Text>
        <TextField
          label="Event Key (Event Name)"
          value={ruleEventKey}
          onChange={setRuleEventKey}
          placeholder="pageView"
          marginBottom="size-200"
          isRequired
          description="The data layer event name to listen for (e.g., pageView, ctaClick, formComplete). Default: pageView"
        />
        
        <Checkbox
          isSelected={buildLibraryAutomatically}
          onChange={setBuildLibraryAutomatically}
          marginBottom="size-200"
        >
          Automatically create and build library after setup
        </Checkbox>
        <Text marginBottom="size-200" UNSAFE_style={{ fontSize: '14px', color: 'rgb(107, 107, 107)' }}>
          When enabled, all created resources (extensions, data elements, rules) will be automatically added to a library and built for deployment.
        </Text>
        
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

        <Flex marginTop="size-300" justifyContent="end">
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