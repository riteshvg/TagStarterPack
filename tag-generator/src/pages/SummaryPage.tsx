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
import { useSearchParams } from 'react-router-dom';
import { 
  getProperties, 
  getAvailableExtensions, 
  getHosts, 
  getEnvironments,
  getDataElements,
  getRules,
  getRuleComponents,
  diagnoseACDLExtension,
  DiagnosticResult,
  getLibraries,
  getLibraryBuilds
} from '../services/reactorService';
import { Property, Extension, DataElement } from '../types/reactor';

const SummaryPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [properties, setProperties] = useState<Property[]>([]);
  const [selectedPropertyId, setSelectedPropertyId] = useState<string>('');
  const [selectedProperty, setSelectedProperty] = useState<Property | null>(null);
  const [extensions, setExtensions] = useState<Extension[]>([]);
  const [dataElements, setDataElements] = useState<DataElement[]>([]);
  const [rules, setRules] = useState<any[]>([]);
  const [ruleComponentsMap, setRuleComponentsMap] = useState<Map<string, any[]>>(new Map());
  const [hosts, setHosts] = useState<any[]>([]);
  const [environments, setEnvironments] = useState<any[]>([]);
  const [libraries, setLibraries] = useState<any[]>([]);
  const [libraryBuildsMap, setLibraryBuildsMap] = useState<Map<string, any[]>>(new Map());
  const [loadingDetails, setLoadingDetails] = useState<boolean>(false);
  const [diagnosticResult, setDiagnosticResult] = useState<DiagnosticResult | null>(null);
  const [runningDiagnostics, setRunningDiagnostics] = useState<boolean>(false);

  // Fetch all properties on mount
  useEffect(() => {
    const fetchProperties = async () => {
      try {
        setLoading(true);
        const propertiesData = await getProperties();
        setProperties(propertiesData);
        
        // Check if newPropertyId is in query params and select that property
        const newPropertyId = searchParams.get('newPropertyId');
        if (newPropertyId && propertiesData.find(p => p.id === newPropertyId)) {
          setSelectedPropertyId(newPropertyId);
        } else if (propertiesData.length > 0) {
          // Select the first property by default if available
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
        
        // Fetch data elements for this property
        const dataElementsData = await getDataElements(selectedPropertyId);
        setDataElements(dataElementsData);
        
        // Fetch rules for this property
        const rulesData = await getRules(selectedPropertyId);
        setRules(rulesData);
        
        // Fetch rule components for each rule
        const componentsMap = new Map<string, any[]>();
        for (const rule of rulesData) {
          try {
            const components = await getRuleComponents(rule.id);
            componentsMap.set(rule.id, components);
          } catch (err) {
            console.error(`Error fetching components for rule ${rule.id}:`, err);
            componentsMap.set(rule.id, []);
          }
        }
        setRuleComponentsMap(componentsMap);
        
        // Fetch hosts for this property
        const hostsData = await getHosts(selectedPropertyId);
        setHosts(hostsData);
        
        // Fetch environments for this property
        const environmentsData = await getEnvironments(selectedPropertyId);
        setEnvironments(environmentsData);
        
        // Fetch libraries for this property
        const librariesData = await getLibraries(selectedPropertyId);
        setLibraries(librariesData);
        
        // Fetch builds for each library
        const buildsMap = new Map<string, any[]>();
        for (const library of librariesData) {
          try {
            const builds = await getLibraryBuilds(library.id);
            buildsMap.set(library.id, builds);
          } catch (err) {
            console.error(`Error fetching builds for library ${library.id}:`, err);
            buildsMap.set(library.id, []);
          }
        }
        setLibraryBuildsMap(buildsMap);
        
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
      extensions,
      dataElements,
      rules: rules.map(rule => ({
        ...rule,
        components: ruleComponentsMap.get(rule.id) || []
      })),
      libraries: libraries.map(library => ({
        ...library,
        builds: libraryBuildsMap.get(library.id) || []
      }))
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

  // Handle diagnostic test
  const handleRunDiagnostics = async () => {
    if (!selectedPropertyId) return;
    
    try {
      setRunningDiagnostics(true);
      setDiagnosticResult(null);
      
      console.log('Running diagnostics for property:', selectedPropertyId);
      const result = await diagnoseACDLExtension(selectedPropertyId);
      setDiagnosticResult(result);
      
      if (result.success) {
        console.log('Diagnostics completed successfully. Check console for detailed output.');
      } else {
        console.error('Diagnostics failed:', result.error);
      }
    } catch (error: any) {
      console.error('Error running diagnostics:', error);
      setDiagnosticResult({
        success: false,
        error: error.message || 'Failed to run diagnostics'
      });
    } finally {
      setRunningDiagnostics(false);
    }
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
          <>
            <Button 
              variant="primary" 
              onPress={handleDownloadSummary}
              isDisabled={loadingDetails}
            >
              Download Summary
            </Button>
            <Button 
              variant="secondary" 
              onPress={handleRunDiagnostics}
              isDisabled={loadingDetails || runningDiagnostics}
            >
              {runningDiagnostics ? 'Running Diagnostics...' : 'Test Data Element Discovery'}
            </Button>
          </>
        )}
      </Flex>
      
      {/* Loading indicator */}
      {loadingDetails && (
        <Flex alignItems="center" marginY="size-300">
          <ProgressCircle size="S" isIndeterminate aria-label="Loading property details" marginEnd="size-100" />
          <Text>Loading property details...</Text>
        </Flex>
      )}
      
      {/* Diagnostic Results */}
      {diagnosticResult && (
        <View marginY="size-300" padding="size-200" UNSAFE_style={{ 
          backgroundColor: diagnosticResult.success ? '#e8f5e9' : '#ffebee',
          borderRadius: '4px',
          border: `1px solid ${diagnosticResult.success ? '#4caf50' : '#f44336'}`
        }}>
          <Heading level={3}>
            {diagnosticResult.success ? '✓ Diagnostic Results' : '✗ Diagnostic Failed'}
          </Heading>
          {diagnosticResult.success ? (
            <View marginTop="size-100">
              <Text><strong>Extension ID:</strong> {diagnosticResult.extensionId}</Text>
              <Text marginTop="size-100">
                <strong>Available Data Element Types:</strong> {diagnosticResult.types?.length || 0}
              </Text>
              {diagnosticResult.types && diagnosticResult.types.length > 0 && (
                <Well marginTop="size-200">
                  <Flex direction="column" gap="size-100">
                    {diagnosticResult.types.map((type, index) => (
                      <View key={index} paddingY="size-50">
                        <Text><strong>{type.displayName}</strong></Text>
                        <Text UNSAFE_style={{ fontSize: '12px' }}>Name: {type.name}</Text>
                        <Text UNSAFE_style={{ fontSize: '12px', fontFamily: 'monospace' }}>
                          ID: {type.delegateDescriptorId}
                        </Text>
                      </View>
                    ))}
                  </Flex>
                </Well>
              )}
              <Text marginTop="size-200" UNSAFE_style={{ fontSize: '12px' }}>
                Check the browser console for detailed diagnostic output.
              </Text>
            </View>
          ) : (
            <Text marginTop="size-100">{diagnosticResult.error}</Text>
          )}
        </View>
      )}
      
      {/* Property Summary Tabs */}
      {selectedProperty && !loadingDetails && (
        <Tabs marginY="size-300">
          <TabList>
            <Item key="overview">Overview</Item>
            <Item key="hosts">Hosts</Item>
            <Item key="environments">Environments</Item>
            <Item key="extensions">Extensions</Item>
            <Item key="data-elements">Data Elements</Item>
            <Item key="rules">Rules</Item>
            <Item key="libraries">Libraries</Item>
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
                    <Text>Total Data Elements: <strong>{dataElements.length}</strong></Text>
                    <Text>Total Rules: <strong>{rules.length}</strong></Text>
                    <Text>Total Libraries: <strong>{libraries.length}</strong></Text>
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
            
            {/* Data Elements Panel */}
            <Item key="data-elements">
              <View paddingY="size-300">
                <Heading level={3}>Data Elements ({dataElements.length})</Heading>
                
                {dataElements.length === 0 ? (
                  <Text>No data elements found for this property.</Text>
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
                          <th style={{ padding: '10px', textAlign: 'left' }}>Name</th>
                          <th style={{ padding: '10px', textAlign: 'left' }}>Type</th>
                          <th style={{ padding: '10px', textAlign: 'left' }}>Enabled</th>
                          <th style={{ padding: '10px', textAlign: 'left' }}>ID</th>
                        </tr>
                      </thead>
                      <tbody>
                        {dataElements.map(dataElement => {
                          // Extract delegate descriptor ID to show type
                          const delegateId = dataElement.attributes.delegate_descriptor_id || '';
                          const typeParts = delegateId.split('::');
                          const typeName = typeParts.length > 2 ? typeParts[2] : delegateId;
                          
                          return (
                            <tr key={dataElement.id} style={{ 
                              borderBottom: '1px solid var(--spectrum-global-color-gray-200)'
                            }}>
                              <td style={{ padding: '10px' }}>{dataElement.attributes.name}</td>
                              <td style={{ padding: '10px' }}>
                                <Text UNSAFE_style={{ fontSize: '12px' }}>
                                  {typeName || 'Unknown'}
                                </Text>
                              </td>
                              <td style={{ padding: '10px' }}>
                                {dataElement.attributes.enabled ? 
                                  <Text UNSAFE_style={{ color: 'rgb(38, 142, 108)' }}>Yes</Text> : 
                                  <Text UNSAFE_style={{ color: 'rgb(215, 55, 63)' }}>No</Text>}
                              </td>
                              <td style={{ padding: '10px' }}>
                                <Text UNSAFE_style={{ fontFamily: 'monospace', fontSize: '12px' }}>
                                  {dataElement.id}
                                </Text>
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
            
            {/* Rules Panel */}
            <Item key="rules">
              <View paddingY="size-300">
                <Heading level={3}>Rules ({rules.length})</Heading>
                
                {rules.length === 0 ? (
                  <Text>No rules found for this property.</Text>
                ) : (
                  <div style={{ 
                    width: '100%',
                    marginTop: '20px'
                  }}>
                    {rules.map((rule) => {
                      const components = ruleComponentsMap.get(rule.id) || [];
                      
                      // Categorize components by type
                      const eventComponents = components.filter((comp: any) => 
                        comp.attributes.delegate_descriptor_id?.includes('events')
                      );
                      const conditionComponents = components.filter((comp: any) => 
                        comp.attributes.delegate_descriptor_id?.includes('conditions')
                      );
                      const actionComponents = components.filter((comp: any) => 
                        comp.attributes.delegate_descriptor_id?.includes('actions')
                      );
                      
                      return (
                        <Well key={rule.id} marginBottom="size-300">
                          <Flex direction="column" gap="size-200">
                            <Flex direction="row" justifyContent="space-between" alignItems="center">
                              <View>
                                <Heading level={4}>{rule.attributes.name}</Heading>
                                <Text UNSAFE_style={{ fontSize: '12px', fontFamily: 'monospace' }}>
                                  ID: {rule.id}
                                </Text>
                              </View>
                              <View>
                                {rule.attributes.enabled ? 
                                  <Text UNSAFE_style={{ color: 'rgb(38, 142, 108)', fontWeight: 'bold' }}>Enabled</Text> : 
                                  <Text UNSAFE_style={{ color: 'rgb(215, 55, 63)', fontWeight: 'bold' }}>Disabled</Text>}
                              </View>
                            </Flex>
                            
                            <Divider size="S" />
                            
                            {/* Events Section */}
                            <View>
                              <Text UNSAFE_style={{ fontWeight: 'bold', marginBottom: '8px' }}>
                                Events ({eventComponents.length})
                              </Text>
                              {eventComponents.length === 0 ? (
                                <Text UNSAFE_style={{ fontSize: '12px', fontStyle: 'italic' }}>
                                  No events configured
                                </Text>
                              ) : (
                                <View marginStart="size-200">
                                  {eventComponents.map((event: any, idx: number) => {
                                    const settings = event.attributes.settings ? 
                                      JSON.parse(event.attributes.settings) : {};
                                    const delegateId = event.attributes.delegate_descriptor_id || '';
                                    const eventType = delegateId.split('::').pop() || delegateId;
                                    
                                    return (
                                      <View key={event.id} marginBottom="size-100">
                                        <Text UNSAFE_style={{ fontSize: '12px', fontWeight: 'bold' }}>
                                          {idx + 1}. {event.attributes.name || 'Unnamed Event'}
                                        </Text>
                                        <Text UNSAFE_style={{ fontSize: '11px', fontFamily: 'monospace' }}>
                                          Type: {eventType}
                                        </Text>
                                        {settings.specificEvent && (
                                          <Text UNSAFE_style={{ fontSize: '11px' }}>
                                            Specific Event: <strong>{settings.specificEvent}</strong>
                                          </Text>
                                        )}
                                        {settings.scope && (
                                          <Text UNSAFE_style={{ fontSize: '11px' }}>
                                            Scope: <strong>{settings.scope}</strong>
                                          </Text>
                                        )}
                                      </View>
                                    );
                                  })}
                                </View>
                              )}
                            </View>
                            
                            {/* Conditions Section */}
                            <View>
                              <Text UNSAFE_style={{ fontWeight: 'bold', marginBottom: '8px' }}>
                                Conditions ({conditionComponents.length})
                              </Text>
                              {conditionComponents.length === 0 ? (
                                <Text UNSAFE_style={{ fontSize: '12px', fontStyle: 'italic' }}>
                                  No conditions (rule fires on all events)
                                </Text>
                              ) : (
                                <View marginStart="size-200">
                                  {conditionComponents.map((condition: any, idx: number) => {
                                    const delegateId = condition.attributes.delegate_descriptor_id || '';
                                    const conditionType = delegateId.split('::').pop() || delegateId;
                                    
                                    return (
                                      <View key={condition.id} marginBottom="size-100">
                                        <Text UNSAFE_style={{ fontSize: '12px', fontWeight: 'bold' }}>
                                          {idx + 1}. {condition.attributes.name || 'Unnamed Condition'}
                                        </Text>
                                        <Text UNSAFE_style={{ fontSize: '11px', fontFamily: 'monospace' }}>
                                          Type: {conditionType}
                                        </Text>
                                      </View>
                                    );
                                  })}
                                </View>
                              )}
                            </View>
                            
                            {/* Actions Section */}
                            <View>
                              <Text UNSAFE_style={{ fontWeight: 'bold', marginBottom: '8px' }}>
                                Actions ({actionComponents.length})
                              </Text>
                              {actionComponents.length === 0 ? (
                                <Text UNSAFE_style={{ fontSize: '12px', fontStyle: 'italic' }}>
                                  No actions configured
                                </Text>
                              ) : (
                                <View marginStart="size-200">
                                  {actionComponents.map((action: any, idx: number) => {
                                    const settings = action.attributes.settings ? 
                                      JSON.parse(action.attributes.settings) : {};
                                    const delegateId = action.attributes.delegate_descriptor_id || '';
                                    const actionType = delegateId.split('::').pop() || delegateId;
                                    
                                    return (
                                      <View key={action.id} marginBottom="size-100">
                                        <Text UNSAFE_style={{ fontSize: '12px', fontWeight: 'bold' }}>
                                          {idx + 1}. {action.attributes.name || 'Unnamed Action'}
                                        </Text>
                                        <Text UNSAFE_style={{ fontSize: '11px', fontFamily: 'monospace' }}>
                                          Type: {actionType}
                                        </Text>
                                        {settings.source && (
                                          <View marginTop="size-50">
                                            <Text UNSAFE_style={{ fontSize: '11px', fontWeight: 'bold' }}>
                                              Code:
                                            </Text>
                                            <Well marginTop="size-50">
                                              <Text UNSAFE_style={{ 
                                                fontSize: '11px', 
                                                fontFamily: 'monospace',
                                                whiteSpace: 'pre-wrap',
                                                wordBreak: 'break-all'
                                              }}>
                                                {settings.source}
                                              </Text>
                                            </Well>
                                          </View>
                                        )}
                                        {settings.language && (
                                          <Text UNSAFE_style={{ fontSize: '11px' }}>
                                            Language: <strong>{settings.language}</strong>
                                          </Text>
                                        )}
                                      </View>
                                    );
                                  })}
                                </View>
                              )}
                            </View>
                            
                            {/* Summary */}
                            <Divider size="S" />
                            <Flex direction="row" gap="size-300">
                              <Text UNSAFE_style={{ fontSize: '12px' }}>
                                <strong>Total Components:</strong> {components.length}
                              </Text>
                              <Text UNSAFE_style={{ fontSize: '12px' }}>
                                <strong>Execution Order:</strong> {actionComponents.length > 0 ? 
                                  actionComponents.map((a: any) => a.attributes.order).join(', ') : 'N/A'}
                              </Text>
                            </Flex>
                          </Flex>
                        </Well>
                      );
                    })}
                  </div>
                )}
              </View>
            </Item>
            
            {/* Libraries Panel */}
            <Item key="libraries">
              <View paddingY="size-300">
                <Heading level={3}>Libraries ({libraries.length})</Heading>
                
                {libraries.length === 0 ? (
                  <Text>No libraries found for this property.</Text>
                ) : (
                  <div style={{ 
                    width: '100%',
                    marginTop: '20px'
                  }}>
                    {libraries.map((library) => {
                      const builds = libraryBuildsMap.get(library.id) || [];
                      const latestBuild = builds.length > 0 ? builds[0] : null;
                      
                      return (
                        <Well key={library.id} marginBottom="size-300">
                          <Flex direction="column" gap="size-200">
                            <Flex direction="row" justifyContent="space-between" alignItems="center">
                              <View>
                                <Heading level={4}>{library.attributes.name}</Heading>
                                <Text UNSAFE_style={{ fontSize: '12px', fontFamily: 'monospace' }}>
                                  ID: {library.id}
                                </Text>
                              </View>
                              <View>
                                <Text UNSAFE_style={{ 
                                  fontWeight: 'bold',
                                  color: library.attributes.state === 'published' ? 'rgb(38, 142, 108)' :
                                         library.attributes.state === 'approved' ? 'rgb(25, 118, 210)' :
                                         library.attributes.state === 'submitted' ? 'rgb(255, 152, 0)' :
                                         'rgb(107, 107, 107)'
                                }}>
                                  {library.attributes.state || 'development'}
                                </Text>
                              </View>
                            </Flex>
                            
                            <Divider size="S" />
                            
                            {/* Library Details */}
                            <View>
                              <Text UNSAFE_style={{ fontWeight: 'bold', marginBottom: '8px' }}>
                                Library Details
                              </Text>
                              <Flex direction="column" gap="size-100" marginStart="size-200">
                                <Text UNSAFE_style={{ fontSize: '12px' }}>
                                  <strong>State:</strong> {library.attributes.state || 'development'}
                                </Text>
                                {library.attributes.created_at && (
                                  <Text UNSAFE_style={{ fontSize: '12px' }}>
                                    <strong>Created:</strong> {new Date(library.attributes.created_at).toLocaleString()}
                                  </Text>
                                )}
                                {library.attributes.updated_at && (
                                  <Text UNSAFE_style={{ fontSize: '12px' }}>
                                    <strong>Updated:</strong> {new Date(library.attributes.updated_at).toLocaleString()}
                                  </Text>
                                )}
                                {library.attributes.build_required !== undefined && (
                                  <Text UNSAFE_style={{ fontSize: '12px' }}>
                                    <strong>Build Required:</strong> {library.attributes.build_required ? 'Yes' : 'No'}
                                  </Text>
                                )}
                              </Flex>
                            </View>
                            
                            {/* Builds Section */}
                            <View>
                              <Text UNSAFE_style={{ fontWeight: 'bold', marginBottom: '8px' }}>
                                Builds ({builds.length})
                              </Text>
                              {builds.length === 0 ? (
                                <View marginStart="size-200">
                                  <Text UNSAFE_style={{ fontSize: '12px', fontStyle: 'italic' }}>
                                    No builds found for this library
                                  </Text>
                                </View>
                              ) : (
                                <View marginStart="size-200">
                                  {builds.map((build: any, idx: number) => {
                                    const status = build.attributes.status || 'pending';
                                    const statusColor = status === 'succeeded' ? 'rgb(38, 142, 108)' :
                                                       status === 'failed' ? 'rgb(215, 55, 63)' :
                                                       'rgb(255, 152, 0)';
                                    
                                    return (
                                      <Well key={build.id} marginBottom="size-100">
                                        <Flex direction="column" gap="size-100">
                                          <Flex direction="row" justifyContent="space-between" alignItems="center">
                                            <View>
                                              <Text UNSAFE_style={{ fontSize: '12px', fontWeight: 'bold' }}>
                                                Build #{builds.length - idx}
                                              </Text>
                                              <Text UNSAFE_style={{ fontSize: '11px', fontFamily: 'monospace' }}>
                                                ID: {build.id}
                                              </Text>
                                            </View>
                                            <View>
                                              <Text UNSAFE_style={{ 
                                                fontWeight: 'bold',
                                                color: statusColor
                                              }}>
                                                {status}
                                              </Text>
                                            </View>
                                          </Flex>
                                          
                                          {build.attributes.created_at && (
                                            <Text UNSAFE_style={{ fontSize: '11px' }}>
                                              Created: {new Date(build.attributes.created_at).toLocaleString()}
                                            </Text>
                                          )}
                                          
                                          {build.attributes.completed_at && (
                                            <Text UNSAFE_style={{ fontSize: '11px' }}>
                                              Completed: {new Date(build.attributes.completed_at).toLocaleString()}
                                            </Text>
                                          )}
                                          
                                          {idx === 0 && latestBuild && (
                                            <View marginTop="size-100">
                                              <Divider size="S" />
                                              <Text UNSAFE_style={{ fontSize: '11px', fontWeight: 'bold', marginTop: '8px' }}>
                                                Latest Build Status: {latestBuild.attributes.status}
                                              </Text>
                                            </View>
                                          )}
                                        </Flex>
                                      </Well>
                                    );
                                  })}
                                </View>
                              )}
                            </View>
                            
                            {/* Resources Summary */}
                            {library.relationships && (
                              <View>
                                <Divider size="S" />
                                <Text UNSAFE_style={{ fontWeight: 'bold', marginBottom: '8px' }}>
                                  Resources Summary
                                </Text>
                                <Flex direction="row" gap="size-300" marginStart="size-200">
                                  {library.relationships.extensions && (
                                    <Text UNSAFE_style={{ fontSize: '12px' }}>
                                      <strong>Extensions:</strong> {library.relationships.extensions.data?.length || 0}
                                    </Text>
                                  )}
                                  {library.relationships.data_elements && (
                                    <Text UNSAFE_style={{ fontSize: '12px' }}>
                                      <strong>Data Elements:</strong> {library.relationships.data_elements.data?.length || 0}
                                    </Text>
                                  )}
                                  {library.relationships.rules && (
                                    <Text UNSAFE_style={{ fontSize: '12px' }}>
                                      <strong>Rules:</strong> {library.relationships.rules.data?.length || 0}
                                    </Text>
                                  )}
                                </Flex>
                              </View>
                            )}
                          </Flex>
                        </Well>
                      );
                    })}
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