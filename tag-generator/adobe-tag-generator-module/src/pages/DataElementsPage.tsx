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
  SearchField
} from '@adobe/react-spectrum';
import { getProperties, getDataElements } from '../services/reactorService';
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
  }, [searchQuery, dataElements]);

  // Fetch data elements when property changes
  useEffect(() => {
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

    fetchDataElements();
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

  // Get a friendly name for the data element type based on delegate descriptor ID
  const getDataElementType = (delegateDescriptorId: string) => {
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
  };

  // Update fetch data elements function to update both state variables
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

  // Replace the useEffect that fetches data elements
  useEffect(() => {
    fetchDataElements();
  }, [selectedPropertyId]);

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
            <Button 
              variant="secondary"
              onPress={handleRefreshDataElements}
              isDisabled={loadingDataElements}
            >
              Refresh Data Elements
            </Button>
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
    </View>
  );
};

export default DataElementsPage; 