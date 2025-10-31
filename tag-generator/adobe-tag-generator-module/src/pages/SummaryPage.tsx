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
  TabList,
  TabPanels,
  Tabs,
  Button,
  Well
} from '@adobe/react-spectrum';
import { 
  getProperties, 
  getAvailableExtensions, 
  getHosts, 
  getEnvironments 
} from '../services/reactorService';
import { Property, Extension } from '../types/reactor';

const SummaryPage: React.FC = () => {
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [properties, setProperties] = useState<Property[]>([]);
  const [selectedPropertyId, setSelectedPropertyId] = useState<string>('');
  const [selectedProperty, setSelectedProperty] = useState<Property | null>(null);
  const [extensions, setExtensions] = useState<Extension[]>([]);
  const [hosts, setHosts] = useState<any[]>([]);
  const [environments, setEnvironments] = useState<any[]>([]);
  const [loadingDetails, setLoadingDetails] = useState<boolean>(false);

  // Fetch all properties on mount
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

  // When selected property changes, fetch all related data
  useEffect(() => {
    const fetchPropertyDetails = async () => {
      if (!selectedPropertyId) return;
      
      try {
        setLoadingDetails(true);
        
        // Set the selected property object
        const property = properties.find(p => p.id === selectedPropertyId) || null;
        setSelectedProperty(property);
        
        // Fetch extensions for this property
        const extensionsData = await getAvailableExtensions(selectedPropertyId);
        setExtensions(extensionsData);
        
        // Fetch hosts for this property
        const hostsData = await getHosts(selectedPropertyId);
        setHosts(hostsData);
        
        // Fetch environments for this property
        const environmentsData = await getEnvironments(selectedPropertyId);
        setEnvironments(environmentsData);
        
      } catch (err: any) {
        console.error('Error fetching property details:', err);
        setError(err.message || 'Failed to load property details');
      } finally {
        setLoadingDetails(false);
      }
    };

    fetchPropertyDetails();
  }, [selectedPropertyId, properties]);

  // Handle property selection change
  const handlePropertyChange = (propertyId: string) => {
    setSelectedPropertyId(propertyId);
  };

  // Create download summary function
  const handleDownloadSummary = () => {
    if (!selectedProperty) return;
    
    // Prepare summary data
    const summaryData = {
      property: selectedProperty,
      hosts,
      environments,
      extensions
    };
    
    // Convert to JSON and create download link
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(summaryData, null, 2));
    const downloadAnchorNode = document.createElement('a');
    downloadAnchorNode.setAttribute("href", dataStr);
    downloadAnchorNode.setAttribute("download", `${selectedProperty.attributes.name}-summary.json`);
    document.body.appendChild(downloadAnchorNode);
    downloadAnchorNode.click();
    downloadAnchorNode.remove();
  };

  const getEmbedCode = (environment: any) => {
    if (!environment || !environment.attributes) return '';
    
    const { name, path, stage } = environment.attributes;
    const libraryPath = environment.attributes.library_path || '';
    const libraryName = environment.attributes.library_name || 'launch.js';
    
    // Create embed code based on environment stage
    const envScript = `<!-- Adobe Launch ${name} (${stage}) -->
<script src="${path}/${libraryPath}/${libraryName}" async></script>`;
    
    return envScript;
  };

  const handleCopyEmbedCode = (embedCode: string) => {
    navigator.clipboard.writeText(embedCode).then(() => {
      console.log('Embed code copied to clipboard');
      // You could show a toast notification here
    }, (err) => {
      console.error('Could not copy text: ', err);
    });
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

  if (error) {
    return (
      <View padding="size-400">
        <Heading level={1}>Property Summary</Heading>
        <Divider size="M" />
        <Text UNSAFE_style={{ color: 'rgb(215, 55, 63)' }}>{error}</Text>
      </View>
    );
  }

  if (properties.length === 0) {
    return (
      <View padding="size-400">
        <Heading level={1}>Property Summary</Heading>
        <Divider size="M" />
        <Text>No properties found. Please create a property first.</Text>
      </View>
    );
  }

  return (
    <View padding="size-400">
      <Heading level={1}>Property Summary</Heading>
      <Divider size="M" />
      
      <Content marginY="size-300">
        <Text>
          View a comprehensive summary of your selected property, including its hosts, environments, and extensions.
        </Text>
      </Content>
      
      {/* Property Selector */}
      <Flex direction="row" gap="size-200" alignItems="end" marginY="size-300">
        <Picker 
          label="Select Property" 
          items={properties} 
          selectedKey={selectedPropertyId}
          onSelectionChange={selected => handlePropertyChange(selected as string)}
          width="size-5000"
        >
          {(item) => (
            <Item key={item.id}>
              <Text>{item.attributes.name}</Text>
            </Item>
          )}
        </Picker>
        
        {selectedProperty && (
          <Button 
            variant="primary" 
            onPress={handleDownloadSummary}
            isDisabled={loadingDetails}
          >
            Download Summary
          </Button>
        )}
      </Flex>
      
      {/* Loading indicator */}
      {loadingDetails && (
        <Flex alignItems="center" marginY="size-300">
          <ProgressCircle size="S" isIndeterminate aria-label="Loading property details" marginEnd="size-100" />
          <Text>Loading property details...</Text>
        </Flex>
      )}
      
      {/* Property Summary Tabs */}
      {selectedProperty && !loadingDetails && (
        <Tabs marginY="size-300">
          <TabList>
            <Item key="overview">Overview</Item>
            <Item key="hosts">Hosts</Item>
            <Item key="environments">Environments</Item>
            <Item key="extensions">Extensions</Item>
            <Item key="diagram">Diagram</Item>
          </TabList>
          
          <TabPanels>
            {/* Overview Panel */}
            <Item key="overview">
              <View paddingY="size-300">
                <Heading level={3}>Property Overview</Heading>
                <Well>
                  <Flex direction="column" gap="size-100">
                    <Text>Property ID: <strong>{selectedProperty.id}</strong></Text>
                    <Text>Property Name: <strong>{selectedProperty.attributes.name}</strong></Text>
                    <Text>Platform: <strong>{selectedProperty.attributes.platform}</strong></Text>
                    <Text>Development: <strong>{selectedProperty.attributes.development ? 'Yes' : 'No'}</strong></Text>
                    <Text>Total Hosts: <strong>{hosts.length}</strong></Text>
                    <Text>Total Environments: <strong>{environments.length}</strong></Text>
                    <Text>Total Extensions: <strong>{extensions.length}</strong></Text>
                  </Flex>
                </Well>
              </View>
            </Item>
            
            {/* Hosts Panel */}
            <Item key="hosts">
              <View paddingY="size-300">
                <Heading level={3}>Hosts ({hosts.length})</Heading>
                
                {hosts.length === 0 ? (
                  <Text>No hosts found for this property.</Text>
                ) : (
                  <div style={{ 
                    width: '100%',
                    border: '1px solid var(--spectrum-global-color-gray-300)',
                    borderRadius: 'var(--spectrum-alias-border-radius-regular)',
                    overflow: 'auto',
                    marginTop: '20px'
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
                          <th style={{ padding: '10px', textAlign: 'left' }}>Host Name</th>
                          <th style={{ padding: '10px', textAlign: 'left' }}>Type</th>
                          <th style={{ padding: '10px', textAlign: 'left' }}>ID</th>
                        </tr>
                      </thead>
                      <tbody>
                        {hosts.map(host => (
                          <tr key={host.id} style={{ 
                            borderBottom: '1px solid var(--spectrum-global-color-gray-200)'
                          }}>
                            <td style={{ padding: '10px' }}>{host.attributes.name}</td>
                            <td style={{ padding: '10px' }}>{host.attributes.type_of}</td>
                            <td style={{ padding: '10px' }}>{host.id}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </View>
            </Item>
            
            {/* Environments Panel */}
            <Item key="environments">
              <View paddingY="size-300">
                <Heading level={3}>Environments ({environments.length})</Heading>
                
                {environments.length === 0 ? (
                  <Text>No environments found for this property.</Text>
                ) : (
                  <div style={{ 
                    width: '100%',
                    border: '1px solid var(--spectrum-global-color-gray-300)',
                    borderRadius: 'var(--spectrum-alias-border-radius-regular)',
                    overflow: 'auto',
                    marginTop: '20px'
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
                          <th style={{ padding: '10px', textAlign: 'left' }}>Environment Name</th>
                          <th style={{ padding: '10px', textAlign: 'left' }}>Stage</th>
                          <th style={{ padding: '10px', textAlign: 'left' }}>Path</th>
                          <th style={{ padding: '10px', textAlign: 'left' }}>Embed Code</th>
                          <th style={{ padding: '10px', textAlign: 'left' }}>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {environments.map(env => {
                          const embedCode = getEmbedCode(env);
                          return (
                            <tr key={env.id} style={{ 
                              borderBottom: '1px solid var(--spectrum-global-color-gray-200)'
                            }}>
                              <td style={{ padding: '10px' }}>{env.attributes.name}</td>
                              <td style={{ padding: '10px' }}>{env.attributes.stage}</td>
                              <td style={{ padding: '10px' }}>{env.attributes.path}</td>
                              <td style={{ padding: '10px' }}>
                                <div style={{ 
                                  maxWidth: '400px', 
                                  overflow: 'hidden', 
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap'
                                }}>
                                  {embedCode}
                                </div>
                              </td>
                              <td style={{ padding: '10px' }}>
                                <Button 
                                  variant="primary" 
                                  onPress={() => handleCopyEmbedCode(embedCode)}
                                  isQuiet
                                >
                                  Copy
                                </Button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </View>
            </Item>
            
            {/* Extensions Panel */}
            <Item key="extensions">
              <View paddingY="size-300">
                <Heading level={3}>Extensions ({extensions.length})</Heading>
                
                {extensions.length === 0 ? (
                  <Text>No extensions found for this property.</Text>
                ) : (
                  <div style={{ 
                    width: '100%',
                    border: '1px solid var(--spectrum-global-color-gray-300)',
                    borderRadius: 'var(--spectrum-alias-border-radius-regular)',
                    overflow: 'auto',
                    marginTop: '20px'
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
                          <th style={{ padding: '10px', textAlign: 'left' }}>Extension Name</th>
                          <th style={{ padding: '10px', textAlign: 'left' }}>Version</th>
                          <th style={{ padding: '10px', textAlign: 'left' }}>ID</th>
                        </tr>
                      </thead>
                      <tbody>
                        {extensions.map(extension => (
                          <tr key={extension.id} style={{ 
                            borderBottom: '1px solid var(--spectrum-global-color-gray-200)'
                          }}>
                            <td style={{ padding: '10px' }}>{extension.attributes.display_name || extension.attributes.name}</td>
                            <td style={{ padding: '10px' }}>{extension.attributes.version}</td>
                            <td style={{ padding: '10px' }}>{extension.id}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </View>
            </Item>
            
            {/* Diagram Panel */}
            <Item key="diagram">
              <View paddingY="size-300">
                <Heading level={3}>Property Setup Diagram</Heading>
                
                <div style={{ 
                  padding: '20px',
                  marginTop: '20px',
                  backgroundColor: 'var(--spectrum-global-color-gray-50)',
                  borderRadius: 'var(--spectrum-alias-border-radius-regular)',
                  overflowX: 'auto'
                }}>
                  {/* Property Box */}
                  <div style={{
                    border: '2px solid var(--spectrum-global-color-blue-500)',
                    borderRadius: '8px',
                    padding: '20px',
                    backgroundColor: 'white',
                    maxWidth: '1000px',
                    margin: '0 auto'
                  }}>
                    <Heading level={4} marginTop="size-0">Property: {selectedProperty.attributes.name}</Heading>
                    <Text>ID: {selectedProperty.id}</Text>
                    
                    {/* Host Section */}
                    <div style={{ marginTop: '20px' }}>
                      <Heading level={5} marginY="size-100">Hosts ({hosts.length})</Heading>
                      <div style={{ 
                        display: 'flex', 
                        flexWrap: 'wrap', 
                        gap: '10px',
                        marginBottom: '20px'
                      }}>
                        {hosts.map(host => (
                          <div key={host.id} style={{
                            border: '1px solid var(--spectrum-global-color-seafoam-600)',
                            borderRadius: '6px',
                            padding: '10px',
                            backgroundColor: 'var(--spectrum-global-color-seafoam-50)',
                            minWidth: '200px'
                          }}>
                            <Text><strong>{host.attributes.name}</strong></Text>
                            <Text>Type: {host.attributes.type_of}</Text>
                          </div>
                        ))}
                      </div>
                    </div>
                    
                    {/* Environment Section */}
                    <div style={{ marginTop: '20px' }}>
                      <Heading level={5} marginY="size-100">Environments ({environments.length})</Heading>
                      <div style={{ 
                        display: 'flex', 
                        flexWrap: 'wrap', 
                        gap: '15px',
                        marginBottom: '20px'
                      }}>
                        {environments.map(env => (
                          <div key={env.id} style={{
                            border: '1px solid var(--spectrum-global-color-purple-600)',
                            borderRadius: '6px',
                            padding: '10px',
                            backgroundColor: 'var(--spectrum-global-color-purple-50)',
                            minWidth: '200px'
                          }}>
                            <Text><strong>{env.attributes.name}</strong></Text>
                            <Text>Stage: {env.attributes.stage}</Text>
                            <Text>Path: {env.attributes.path}</Text>
                          </div>
                        ))}
                      </div>
                    </div>
                    
                    {/* Extensions Section */}
                    <div style={{ marginTop: '20px' }}>
                      <Heading level={5} marginY="size-100">Extensions ({extensions.length})</Heading>
                      <div style={{ 
                        display: 'flex', 
                        flexWrap: 'wrap', 
                        gap: '10px',
                        marginBottom: '10px'
                      }}>
                        {extensions.slice(0, 8).map(extension => (
                          <div key={extension.id} style={{
                            border: '1px solid var(--spectrum-global-color-orange-600)',
                            borderRadius: '6px',
                            padding: '10px',
                            backgroundColor: 'var(--spectrum-global-color-orange-50)',
                            minWidth: '180px',
                            maxWidth: '220px'
                          }}>
                            <Text><strong>{extension.attributes.display_name || extension.attributes.name}</strong></Text>
                            <Text>Version: {extension.attributes.version}</Text>
                          </div>
                        ))}
                        
                        {extensions.length > 8 && (
                          <div style={{
                            border: '1px dashed var(--spectrum-global-color-gray-600)',
                            borderRadius: '6px',
                            padding: '10px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            minWidth: '180px',
                            backgroundColor: 'var(--spectrum-global-color-gray-50)'
                          }}>
                            <Text>+{extensions.length - 8} more extensions</Text>
                          </div>
                        )}
                      </div>
                    </div>
                    
                    {/* Data Flow Arrows */}
                    <div style={{ 
                      marginTop: '30px', 
                      padding: '15px',
                      border: '1px dashed var(--spectrum-global-color-gray-400)',
                      borderRadius: '6px',
                      backgroundColor: 'var(--spectrum-global-color-gray-75)'
                    }}>
                      <Text><strong>Implementation Flow:</strong></Text>
                      <Text>Property → Hosts → Environments → Extensions → Tag Runtime</Text>
                    </div>
                    
                  </div>
                </div>
              </View>
            </Item>
          </TabPanels>
        </Tabs>
      )}
    </View>
  );
};

export default SummaryPage; 