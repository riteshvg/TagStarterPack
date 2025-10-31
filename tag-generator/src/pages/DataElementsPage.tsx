import React, { useState, useEffect } from 'react';
import { 
  View, 
  Heading, 
  Divider, 
  Content, 
  Text, 
  ProgressCircle, 
  Flex,
  Picker,
  Item,
  Well,
  Button,
  DialogContainer,
  Dialog,
  ButtonGroup,
  SearchField,
  Form,
  TextField,
  Checkbox,
  RadioGroup,
  Radio,
  ProgressBar
} from '@adobe/react-spectrum';
import { 
  getProperties, 
  getDataElements, 
  createDataElements,
  getACDLExtensionId,
  STANDARD_ACDL_DATA_ELEMENTS,
  DataElementConfig,
  DataElementCreationResult
} from '../services/reactorService';
import { Property } from '../types/reactor';

const DataElementsPage: React.FC = () => {
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [properties, setProperties] = useState<Property[]>([]);
  const [selectedPropertyId, setSelectedPropertyId] = useState<string>('');
  const [dataElements, setDataElements] = useState<any[]>([]);
  const [filteredDataElements, setFilteredDataElements] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [loadingDataElements, setLoadingDataElements] = useState<boolean>(false);
  const [selectedDataElement, setSelectedDataElement] = useState<any | null>(null);
  const [showDetailsDialog, setShowDetailsDialog] = useState<boolean>(false);
  
  // Data element creation state
  const [showCreateDialog, setShowCreateDialog] = useState<boolean>(false);
  const [useStandardSet, setUseStandardSet] = useState<boolean>(true);
  const [customDataElements, setCustomDataElements] = useState<DataElementConfig[]>([
    { name: '', type: 'computed-state', path: '', enabled: true }
  ]);
  const [creating, setCreating] = useState<boolean>(false);
  const [creationResult, setCreationResult] = useState<DataElementCreationResult | null>(null);
  const [showResultsDialog, setShowResultsDialog] = useState<boolean>(false);
  const [acdlExtensionStatus, setAcdlExtensionStatus] = useState<'checking' | 'found' | 'not-found' | null>(null);

  // Fetch properties on mount
  useEffect(() => {
    const fetchProperties = async () => {
      try {
        setLoading(true);
        const propertiesData = await getProperties();
        setProperties(propertiesData);
        
        // Select the first property by default if available
        if (propertiesData.length > 0) {
          setSelectedPropertyId(propertiesData[0].id);
        }
      } catch (err: any) {
        console.error('Error fetching properties:', err);
        setError(err.message || 'Failed to load properties');
      } finally {
        setLoading(false);
      }
    };

    fetchProperties();
  }, []);

  // Get a friendly name for the data element type based on delegate descriptor ID
  const getDataElementType = React.useCallback((delegateDescriptorId: string) => {
    if (!delegateDescriptorId) return 'Unknown';
    
    const parts = delegateDescriptorId.split('::');
    const extensionName = parts[0] || 'Unknown';
    const typeIdentifier = parts[1] || '';
    
    // Format the extension name to be more readable
    const formattedName = extensionName
      .replace(/-/g, ' ')
      .replace(/\b\w/g, (char) => char.toUpperCase());
    
    // If there's additional type information, include it
    if (typeIdentifier && typeIdentifier !== 'dataElement') {
      return `${formattedName} - ${typeIdentifier.replace('dataElement', '')}`;
    }
    
    return formattedName;
  }, []);

  // Filter data elements when search query changes
  useEffect(() => {
    if (!searchQuery.trim()) {
      setFilteredDataElements(dataElements);
    } else {
      const query = searchQuery.toLowerCase();
      const filtered = dataElements.filter(element => 
        element.attributes.name.toLowerCase().includes(query) ||
        getDataElementType(element.attributes.delegate_descriptor_id).toLowerCase().includes(query)
      );
      setFilteredDataElements(filtered);
    }
  }, [searchQuery, dataElements, getDataElementType]);

  // Fetch data elements function (defined before useEffect)
  const fetchDataElements = async () => {
    if (!selectedPropertyId) return;
    
    try {
      setLoadingDataElements(true);
      const dataElementsData = await getDataElements(selectedPropertyId);
      setDataElements(dataElementsData);
      setFilteredDataElements(dataElementsData);
      setSearchQuery('');
    } catch (err: any) {
      console.error('Error fetching data elements:', err);
      setError(err.message || 'Failed to load data elements');
    } finally {
      setLoadingDataElements(false);
    }
  };

  // Fetch data elements when property changes
  useEffect(() => {
    fetchDataElements();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedPropertyId]);

  // Handle property selection change
  const handlePropertyChange = (propertyId: string) => {
    setSelectedPropertyId(propertyId);
  };

  // Handle viewing data element details
  const handleViewDetails = (dataElement: any) => {
    setSelectedDataElement(dataElement);
    setShowDetailsDialog(true);
  };

  // Format data element settings for display
  const formatSettings = (settings: any) => {
    if (!settings) return 'No settings available';
    
    try {
      // If settings is a string, try to parse it
      const settingsObj = typeof settings === 'string' ? JSON.parse(settings) : settings;
      return JSON.stringify(settingsObj, null, 2);
    } catch (e) {
      // If we can't parse it, return it as is
      return typeof settings === 'string' ? settings : JSON.stringify(settings);
    }
  };

  // Check ACDL extension status when property changes
  useEffect(() => {
    const checkACDL = async () => {
      if (!selectedPropertyId) {
        setAcdlExtensionStatus(null);
        return;
      }
      
      try {
        setAcdlExtensionStatus('checking');
        await getACDLExtensionId(selectedPropertyId);
        setAcdlExtensionStatus('found');
      } catch (err: any) {
        console.warn('ACDL extension not found:', err);
        setAcdlExtensionStatus('not-found');
      }
    };
    
    checkACDL();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedPropertyId]);

  // Handle opening create dialog
  const handleOpenCreateDialog = () => {
    if (!selectedPropertyId) {
      setError('Please select a property first');
      return;
    }
    if (acdlExtensionStatus === 'not-found') {
      setError('Adobe Client Data Layer extension is not installed on this property. Please install it first.');
      return;
    }
    setShowCreateDialog(true);
    setCustomDataElements([{ name: '', type: 'computed-state', path: '', enabled: true }]);
    setUseStandardSet(true);
  };

  // Handle adding custom data element
  const handleAddCustomDataElement = () => {
    setCustomDataElements([...customDataElements, { name: '', type: 'computed-state', path: '', enabled: true }]);
  };

  // Handle removing custom data element
  const handleRemoveCustomDataElement = (index: number) => {
    setCustomDataElements(customDataElements.filter((_, i) => i !== index));
  };

  // Handle updating custom data element
  const handleUpdateCustomDataElement = (index: number, field: keyof DataElementConfig, value: any) => {
    const updated = [...customDataElements];
    updated[index] = { ...updated[index], [field]: value };
    setCustomDataElements(updated);
  };

  // Handle creating data elements
  const handleCreateDataElements = async () => {
    if (!selectedPropertyId) return;
    
    try {
      setCreating(true);
      setError(null);
      
      let configsToCreate: DataElementConfig[] = [];
      
      if (useStandardSet) {
        configsToCreate = [...STANDARD_ACDL_DATA_ELEMENTS];
      }
      
      // Add custom data elements (filter out empty ones)
      const validCustom = customDataElements.filter(
        (de) => de.name && de.name.trim().length > 0
      );
      configsToCreate = [...configsToCreate, ...validCustom];
      
      if (configsToCreate.length === 0) {
        setError('No data elements to create');
        setCreating(false);
        return;
      }
      
      console.log(`Creating ${configsToCreate.length} data elements...`);
      const result = await createDataElements(selectedPropertyId, configsToCreate);
      
      setCreationResult(result);
      setShowCreateDialog(false);
      setShowResultsDialog(true);
      
      // Refresh data elements list
      await fetchDataElements();
    } catch (err: any) {
      console.error('Error creating data elements:', err);
      setError(err.message || 'Failed to create data elements');
    } finally {
      setCreating(false);
    }
  };

  // Update handleRefreshDataElements to use fetchDataElements
  const handleRefreshDataElements = async () => {
    if (!selectedPropertyId) return;
    
    try {
      setError(null);
      await fetchDataElements();
      console.log('Data elements refreshed successfully');
    } catch (err: any) {
      console.error('Error refreshing data elements:', err);
      setError(err.message || 'Failed to refresh data elements');
    }
  };

  // Clear search
  const handleClearSearch = () => {
    setSearchQuery('');
  };

  // Add a function to handle refreshing properties
  const handleRefreshProperties = async () => {
    try {
      setLoading(true);
      setError(null);
      const propertiesData = await getProperties();
      setProperties(propertiesData);
      
      // If the currently selected property doesn't exist anymore, select the first one
      if (propertiesData.length > 0 && !propertiesData.some(p => p.id === selectedPropertyId)) {
        setSelectedPropertyId(propertiesData[0].id);
      }
      
      console.log('Properties refreshed successfully');
    } catch (err: any) {
      console.error('Error refreshing properties:', err);
      setError(err.message || 'Failed to refresh properties');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <View padding="size-400">
        <Flex alignItems="center" justifyContent="center" height="size-3000">
          <ProgressCircle size="L" isIndeterminate aria-label="Loading properties" />
        </Flex>
      </View>
    );
  }

  return (
    <View padding="size-400">
      <Heading level={1}>Data Elements</Heading>
      <Divider size="M" />
      
      <Content marginY="size-300">
        <Text>
          This page allows you to view data elements for your Adobe Tags property.
          Data elements serve as variables to collect, store, and deliver data across marketing and ad technologies.
        </Text>
      </Content>

      {/* Error display */}
      {error && (
        <View 
          backgroundColor="negative"
          padding="size-200" 
          marginY="size-200" 
          borderRadius="medium"
        >
          <Text UNSAFE_style={{ color: 'rgb(215, 55, 63)' }}>{error}</Text>
        </View>
      )}

      {/* Property Selection */}
      <Flex direction="column" gap="size-200" marginY="size-300">
        <Flex direction="row" alignItems="center" justifyContent="space-between">
          <Heading level={3}>Select Property</Heading>
          <Button 
            variant="secondary" 
            onPress={handleRefreshProperties}
            isDisabled={loading}
          >
            Refresh Properties
          </Button>
        </Flex>
        <Flex direction="row" gap="size-200" alignItems="end">
          <Picker 
            label="Property" 
            items={properties} 
            selectedKey={selectedPropertyId}
            onSelectionChange={selected => handlePropertyChange(selected as string)}
            width="size-5000"
            isDisabled={loading}
          >
            {(item) => (
              <Item key={item.id}>
                <Text>{item.attributes.name}</Text>
              </Item>
            )}
          </Picker>
          <Text>
            {properties.length} properties available
          </Text>
        </Flex>
      </Flex>

      {/* Show data elements */}
      {selectedPropertyId && (
        <>
          <Flex direction="row" alignItems="center" justifyContent="space-between" marginTop="size-300">
            <Heading level={3}>Data Elements</Heading>
            <Flex direction="row" gap="size-100">
              {acdlExtensionStatus === 'checking' && (
                <Flex alignItems="center" gap="size-50">
                  <ProgressCircle size="S" isIndeterminate aria-label="Checking extension" />
                  <Text>Checking ACDL extension...</Text>
                </Flex>
              )}
              {acdlExtensionStatus === 'found' && (
                <Button 
                  variant="primary"
                  onPress={handleOpenCreateDialog}
                  isDisabled={creating || loadingDataElements}
                >
                  Create Data Elements
                </Button>
              )}
              {acdlExtensionStatus === 'not-found' && (
                <View 
                  backgroundColor="negative" 
                  padding="size-100" 
                  marginEnd="size-100"
                  borderRadius="regular"
                >
                  <Text UNSAFE_style={{ fontSize: '12px', color: 'rgb(215, 55, 63)' }}>
                    ACDL extension not installed
                  </Text>
                </View>
              )}
              <Button 
                variant="secondary"
                onPress={handleRefreshDataElements}
                isDisabled={loadingDataElements}
              >
                Refresh Data Elements
              </Button>
            </Flex>
          </Flex>
          
          {/* Add search filter */}
          {dataElements.length > 0 && (
            <Flex direction="row" gap="size-100" marginY="size-200">
              <SearchField
                label="Filter data elements"
                value={searchQuery}
                onChange={setSearchQuery}
                width="size-3600"
                placeholder="Search by name or type"
              />
              {searchQuery && (
                <Button
                  variant="secondary"
                  onPress={handleClearSearch}
                  marginTop="size-300"
                >
                  Clear
                </Button>
              )}
            </Flex>
          )}
          
          {loadingDataElements ? (
            <Flex alignItems="center" marginY="size-300">
              <ProgressCircle size="S" isIndeterminate aria-label="Loading data elements" marginEnd="size-100" />
              <Text>Loading data elements...</Text>
            </Flex>
          ) : dataElements.length > 0 ? (
            <View marginTop="size-200">
              <div style={{ 
                width: '100%',
                border: '1px solid var(--spectrum-global-color-gray-300)',
                borderRadius: 'var(--spectrum-alias-border-radius-regular)',
                overflow: 'auto'
              }}>
                <table style={{ 
                  width: '100%', 
                  borderCollapse: 'collapse' 
                }}>
                  <thead style={{ 
                    backgroundColor: 'var(--spectrum-global-color-gray-75)',
                    borderBottom: '1px solid var(--spectrum-global-color-gray-300)'
                  }}>
                    <tr>
                      <th style={{ padding: '10px', textAlign: 'left' }}>Name</th>
                      <th style={{ padding: '10px', textAlign: 'left' }}>Type</th>
                      <th style={{ padding: '10px', textAlign: 'left' }}>Enabled</th>
                      <th style={{ padding: '10px', textAlign: 'left' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredDataElements.map(element => (
                      <tr key={element.id} style={{ 
                        borderBottom: '1px solid var(--spectrum-global-color-gray-200)'
                      }}>
                        <td style={{ padding: '10px' }}>{element.attributes.name}</td>
                        <td style={{ padding: '10px' }}>
                          {getDataElementType(element.attributes.delegate_descriptor_id)}
                        </td>
                        <td style={{ padding: '10px' }}>
                          {element.attributes.enabled ? 
                            <Text UNSAFE_style={{ color: 'green' }}>Yes</Text> : 
                            <Text UNSAFE_style={{ color: 'red' }}>No</Text>}
                        </td>
                        <td style={{ padding: '10px' }}>
                          <Button 
                            variant="primary" 
                            onPress={() => handleViewDetails(element)}
                            isQuiet
                          >
                            View Details
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Text marginTop="size-100">
                {searchQuery ? 
                  `Showing ${filteredDataElements.length} of ${dataElements.length} data elements (filtered by "${searchQuery}")` : 
                  `Total: ${dataElements.length} data elements`
                }
              </Text>
            </View>
          ) : (
            <Well marginY="size-300">
              <Text>No data elements found for this property. Data elements need to be created in the Adobe Tags interface.</Text>
            </Well>
          )}
        </>
      )}

      {/* Data Element Details Dialog */}
      <DialogContainer onDismiss={() => setShowDetailsDialog(false)}>
        {showDetailsDialog && selectedDataElement && (
          <Dialog width="size-6000">
            <Heading>Data Element Details</Heading>
            <Divider />
            <Content>
              <Flex direction="column" gap="size-100">
                <Flex gap="size-100">
                  <Text UNSAFE_style={{ fontWeight: 'bold', minWidth: '150px' }}>Name:</Text>
                  <Text>{selectedDataElement.attributes.name}</Text>
                </Flex>
                <Flex gap="size-100">
                  <Text UNSAFE_style={{ fontWeight: 'bold', minWidth: '150px' }}>ID:</Text>
                  <Text>{selectedDataElement.id}</Text>
                </Flex>
                <Flex gap="size-100">
                  <Text UNSAFE_style={{ fontWeight: 'bold', minWidth: '150px' }}>Type:</Text>
                  <Text>{getDataElementType(selectedDataElement.attributes.delegate_descriptor_id)}</Text>
                </Flex>
                <Flex gap="size-100">
                  <Text UNSAFE_style={{ fontWeight: 'bold', minWidth: '150px' }}>Delegate ID:</Text>
                  <Text>{selectedDataElement.attributes.delegate_descriptor_id || 'None'}</Text>
                </Flex>
                <Flex gap="size-100">
                  <Text UNSAFE_style={{ fontWeight: 'bold', minWidth: '150px' }}>Enabled:</Text>
                  <Text>{selectedDataElement.attributes.enabled ? 'Yes' : 'No'}</Text>
                </Flex>
                <Flex gap="size-100">
                  <Text UNSAFE_style={{ fontWeight: 'bold', minWidth: '150px' }}>Default Value:</Text>
                  <Text>{selectedDataElement.attributes.default_value || 'None'}</Text>
                </Flex>
                <Flex gap="size-100">
                  <Text UNSAFE_style={{ fontWeight: 'bold', minWidth: '150px' }}>Force Lower Case:</Text>
                  <Text>{selectedDataElement.attributes.force_lower_case ? 'Yes' : 'No'}</Text>
                </Flex>
                <Flex gap="size-100">
                  <Text UNSAFE_style={{ fontWeight: 'bold', minWidth: '150px' }}>Clean Text:</Text>
                  <Text>{selectedDataElement.attributes.clean_text ? 'Yes' : 'No'}</Text>
                </Flex>
                <Flex gap="size-100">
                  <Text UNSAFE_style={{ fontWeight: 'bold', minWidth: '150px' }}>Storage Duration:</Text>
                  <Text>{selectedDataElement.attributes.storage_duration || 'None'}</Text>
                </Flex>
                
                <Heading level={4} marginTop="size-200">Settings</Heading>
                <div style={{ 
                  padding: '10px',
                  backgroundColor: 'var(--spectrum-global-color-gray-75)',
                  borderRadius: '4px',
                  maxHeight: '300px',
                  overflow: 'auto',
                  fontFamily: 'monospace',
                  whiteSpace: 'pre-wrap'
                }}>
                  {formatSettings(selectedDataElement.attributes.settings)}
                </div>
              </Flex>
            </Content>
            <ButtonGroup>
              <Button variant="secondary" onPress={() => setShowDetailsDialog(false)}>Close</Button>
            </ButtonGroup>
          </Dialog>
        )}
      </DialogContainer>

      {/* Create Data Elements Dialog */}
      <DialogContainer onDismiss={() => !creating && setShowCreateDialog(false)}>
        {showCreateDialog && (
          <Dialog width="size-6000">
            <Heading>Create Data Elements</Heading>
            <Divider />
            <Content>
              <Form>
                <Checkbox
                  isSelected={useStandardSet}
                  onChange={setUseStandardSet}
                  marginBottom="size-200"
                >
                  Use Standard Set ({STANDARD_ACDL_DATA_ELEMENTS.length} predefined data elements)
                </Checkbox>
              </Form>
              
              <Heading level={4} marginTop="size-300">Custom Data Elements</Heading>
              <Text marginBottom="size-200" UNSAFE_style={{ fontSize: '12px', color: 'rgb(107, 107, 107)' }}>
                Add custom data elements or leave empty to only create standard set
              </Text>
              
              <View>
                {customDataElements.map((element, index) => (
                  <Well key={index} marginBottom="size-200">
                    <View padding="size-200">
                      <Flex direction="column" gap="size-100">
                        <Flex direction="row" gap="size-100" alignItems="end">
                          <TextField
                            label="Name"
                            value={element.name}
                            onChange={(value) => handleUpdateCustomDataElement(index, 'name', value)}
                            width="size-3000"
                            isRequired
                            placeholder="ACDL - Page Name"
                          />
                          <RadioGroup
                            label="Type"
                            value={element.type}
                            onChange={(value) => handleUpdateCustomDataElement(index, 'type', value as 'computed-state' | 'size')}
                          >
                            <Radio value="computed-state">Computed State</Radio>
                            <Radio value="size">Data Layer Size</Radio>
                          </RadioGroup>
                          {customDataElements.length > 1 && (
                            <Button
                              variant="negative"
                              onPress={() => handleRemoveCustomDataElement(index)}
                            >
                              Remove
                            </Button>
                          )}
                        </Flex>
                        {element.type === 'computed-state' && (
                          <TextField
                            label="Path"
                            value={element.path || ''}
                            onChange={(value) => handleUpdateCustomDataElement(index, 'path', value)}
                            placeholder="page.name"
                            description="Dot notation path (e.g., page.name). Leave empty for complete state."
                          />
                        )}
                        <TextField
                          label="Default Value (Optional)"
                          value={element.defaultValue || ''}
                          onChange={(value) => handleUpdateCustomDataElement(index, 'defaultValue', value)}
                          placeholder=""
                        />
                      </Flex>
                    </View>
                  </Well>
                ))}
              </View>
              
              <Button
                variant="secondary"
                onPress={handleAddCustomDataElement}
                marginTop="size-100"
              >
                Add Another Data Element
              </Button>
              
              {creating && (
                <View marginTop="size-300">
                  <ProgressBar
                    label="Creating data elements"
                    isIndeterminate
                    aria-label="Creating data elements"
                  />
                  <Text marginTop="size-100">Please wait while data elements are being created...</Text>
                </View>
              )}
            </Content>
            <ButtonGroup>
              <Button 
                variant="secondary" 
                onPress={() => setShowCreateDialog(false)}
                isDisabled={creating}
              >
                Cancel
              </Button>
              <Button 
                variant="primary"
                onPress={handleCreateDataElements}
                isDisabled={creating}
              >
                {creating ? 'Creating...' : 'Create Data Elements'}
              </Button>
            </ButtonGroup>
          </Dialog>
        )}
      </DialogContainer>

      {/* Creation Results Dialog */}
      <DialogContainer onDismiss={() => setShowResultsDialog(false)}>
        {showResultsDialog && creationResult && (
          <Dialog width="size-6000">
            <Heading>Data Element Creation Results</Heading>
            <Divider />
            <Content>
              <View marginBottom="size-200">
                <Text>
                  Created: {creationResult.created.length} of {creationResult.total} data elements
                </Text>
                <Text>
                  Failed: {creationResult.failed.length} of {creationResult.total} data elements
                </Text>
              </View>
              
              {creationResult.created.length > 0 && (
                <View marginBottom="size-300">
                  <Heading level={4}>Successfully Created ({creationResult.created.length})</Heading>
                  <div style={{ 
                    maxHeight: '200px',
                    overflow: 'auto',
                    border: '1px solid var(--spectrum-global-color-gray-300)',
                    borderRadius: '4px',
                    padding: '10px'
                  }}>
                    <ul>
                      {creationResult.created.map((item) => (
                        <li key={item.id}>
                          <Text>{item.name}</Text>
                          <Text UNSAFE_style={{ fontSize: '12px', color: 'rgb(107, 107, 107)' }}>
                            {' '}(ID: {item.id})
                          </Text>
                        </li>
                      ))}
                    </ul>
                  </div>
                </View>
              )}
              
              {creationResult.failed.length > 0 && (
                <View>
                  <Heading level={4}>Failed ({creationResult.failed.length})</Heading>
                  <div style={{ 
                    maxHeight: '200px',
                    overflow: 'auto',
                    border: '1px solid var(--spectrum-global-color-gray-300)',
                    borderRadius: '4px',
                    padding: '10px'
                  }}>
                    <ul>
                      {creationResult.failed.map((item, index) => (
                        <li key={index}>
                          <Text UNSAFE_style={{ color: 'rgb(215, 55, 63)' }}>
                            {item.name}: {item.error}
                          </Text>
                        </li>
                      ))}
                    </ul>
                  </div>
                </View>
              )}
            </Content>
            <ButtonGroup>
              <Button variant="primary" onPress={() => setShowResultsDialog(false)}>
                Close
              </Button>
            </ButtonGroup>
          </Dialog>
        )}
      </DialogContainer>
    </View>
  );
};

export default DataElementsPage; 