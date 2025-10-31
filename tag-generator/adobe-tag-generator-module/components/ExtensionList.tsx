import React, { useState, useEffect } from 'react';
import {
  View,
  Heading,
  Divider,
  Content,
  Text,
  ProgressCircle,
  Button,
  Flex,
  TableView,
  TableHeader,
  TableBody,
  Column,
  Row,
  Cell,
  Checkbox,
  DialogContainer,
  Dialog,
  ButtonGroup,
  TextField,
  Picker,
  Item,
  SearchField,
  ActionButton,
  ButtonGroup as PaginationGroup,
  Tabs,
  TabList,
  TabPanels,
  Item as TabItem,
  Form,
  ProgressBar
} from '@adobe/react-spectrum';
import { getProperties, getAvailableExtensions, installExtension, getExtensionCatalog, getExtensionPackage, createHost, createEnvironment, getHosts, getEnvironments } from '../services/reactorService';
import { Property, Extension } from '../types/reactor';
import { Link } from 'react-router-dom';

const ITEMS_PER_PAGE = 10;

const ExtensionList: React.FC = () => {
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [properties, setProperties] = useState<Property[]>([]);
  const [selectedPropertyId, setSelectedPropertyId] = useState<string>('');
  const [extensions, setExtensions] = useState<any[]>([]);
  const [catalogExtensions, setCatalogExtensions] = useState<any[]>([]);
  const [filteredExtensions, setFilteredExtensions] = useState<any[]>([]);
  const [selectedExtensions, setSelectedExtensions] = useState<Set<string>>(new Set());
  const [installingExtensions, setInstallingExtensions] = useState<Set<string>>(new Set());
  const [showConfirmDialog, setShowConfirmDialog] = useState<boolean>(false);
  const [installationResults, setInstallationResults] = useState<{
    success: string[];
    failed: { id: string; error: string }[];
  }>({ success: [], failed: [] });
  const [showResultsDialog, setShowResultsDialog] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [activeTab, setActiveTab] = useState<string>('catalog');
  const [showSdkConfigDialog, setShowSdkConfigDialog] = useState<boolean>(false);
  const [sdkConfigParams, setSdkConfigParams] = useState({
    instanceName: 'alloy',
    sandbox: '',
    edgeConfigId: '',
    stagingSandbox: '',
    developmentSandbox: '',
    stagingEdgeConfigId: '',
    developmentEdgeConfigId: '',
    eventMerge: false
  });
  const [pendingPropertyId, setPendingPropertyId] = useState<string>('');
  const [showDefaultExtensionsDialog, setShowDefaultExtensionsDialog] = useState<boolean>(false);
  const [defaultExtensionParams, setDefaultExtensionParams] = useState({
    dataLayerName: 'adobeDataLayer'
  });
  const [installationProgress, setInstallationProgress] = useState<{
    total: number;
    current: number;
    message: string;
  }>({ total: 0, current: 0, message: '' });
  const [showProgressDialog, setShowProgressDialog] = useState<boolean>(false);
  const [propertyHosts, setPropertyHosts] = useState<any[]>([]);
  const [loadingHosts, setLoadingHosts] = useState<boolean>(false);
  const [propertyEnvironments, setPropertyEnvironments] = useState<any[]>([]);
  const [loadingEnvironments, setLoadingEnvironments] = useState<boolean>(false);

  // Fetch properties and extension catalog on component mount
  useEffect(() => {
    const fetchInitialData = async () => {
      try {
        setLoading(true);
        
        // Get properties
        const propertiesList = await getProperties();
        console.log('Fetched properties:', propertiesList);
        
        // Fetch the extension catalog
        const catalog = await getExtensionCatalog();
        console.log('Fetched extension catalog:', catalog);
        
        if (propertiesList.length === 0) {
          throw new Error('No properties found. Please create a property first.');
        }
        
        setProperties(propertiesList);
        
        // Select the first property by default
        setSelectedPropertyId(propertiesList[0].id);
        
        // Fetch the extension catalog
        setCatalogExtensions(catalog);
        
      } catch (err: any) {
        console.error('Error fetching initial data:', err);
        setError(err.message || 'Failed to load properties and extension catalog');
      } finally {
        setLoading(false);
      }
    };
    
    fetchInitialData();
  }, []);

  // Fetch property-specific extensions when property changes
  useEffect(() => {
    const fetchPropertyExtensions = async () => {
      if (!selectedPropertyId) return;
      
      try {
        setLoading(true);
        
        // Get available extensions for this property
        const availableExtensions = await getAvailableExtensions(selectedPropertyId);
        console.log('Available extensions for property:', availableExtensions);
        setExtensions(availableExtensions);
        
        // Fetch hosts for this property
        setLoadingHosts(true);
        try {
          const hosts = await getHosts(selectedPropertyId);
          console.log('Hosts for property:', hosts);
          setPropertyHosts(hosts);
        } catch (hostErr) {
          console.error('Error fetching hosts:', hostErr);
        } finally {
          setLoadingHosts(false);
        }
        
        // Fetch environments for this property
        setLoadingEnvironments(true);
        try {
          const environments = await getEnvironments(selectedPropertyId);
          console.log('Environments for property:', environments);
          setPropertyEnvironments(environments);
        } catch (envErr) {
          console.error('Error fetching environments:', envErr);
        } finally {
          setLoadingEnvironments(false);
        }
        
        // Check if this property has no extensions, and if so, prompt for SDK config
        if (availableExtensions.length === 0) {
          console.log('Property has no extensions. Showing SDK configuration dialog...');
          setPendingPropertyId(selectedPropertyId);
          setShowSdkConfigDialog(true);
        }
        
      } catch (err: any) {
        console.error('Error fetching property extensions:', err);
        setError(err.message || 'Failed to load extensions for this property');
      } finally {
        setLoading(false);
      }
    };
    
    console.log('Fetching property extensions for property:', selectedPropertyId);
    fetchPropertyExtensions();
  }, [selectedPropertyId]);

  // Filter extensions when search query or active tab changes
  useEffect(() => {
    const extensionsToFilter = activeTab === 'catalog' ? catalogExtensions : extensions;
    
    if (!searchQuery.trim()) {
      setFilteredExtensions(extensionsToFilter);
    } else {
      const query = searchQuery.toLowerCase();
      const filtered = extensionsToFilter.filter(ext => 
        (ext.attributes.display_name || ext.attributes.name || '').toLowerCase().includes(query) ||
        (ext.attributes.description || '').toLowerCase().includes(query)
      );
      setFilteredExtensions(filtered);
    }
    setCurrentPage(1); // Reset to first page when filtering
  }, [searchQuery, extensions, catalogExtensions, activeTab]);

  // Check if an extension is already installed on the selected property
  const isExtensionInstalled = (extensionId: string): boolean => {
    // Check if the extension is in the property's installed extensions
    if (activeTab === 'property') {
      return true; // All extensions in the property tab are already installed
    }
    
    // For catalog tab, we need to check if the extension package is already installed on the property
    
    // First check if the extension ID itself is in the installed extensions
    if (extensions.some(ext => ext.id === extensionId)) {
      return true;
    }
    
    // Then check if the extension package ID is in the installed extensions
    const extensionToCheck = catalogExtensions.find(ext => ext.id === extensionId);
    if (!extensionToCheck) {
      return false; // Extension not found in catalog
    }
    
    // Get the extension package ID from the catalog extension
    const extensionPackageId = extensionId; // In the catalog, the ID is the extension package ID
    
    // Check if any installed extension uses this extension package
    const installedExtensionPackageIds = extensions.map(ext => 
      ext.relationships?.extension_package?.data?.id
    ).filter(Boolean);
    
    return installedExtensionPackageIds.includes(extensionPackageId);
  };

  // Function to set up hosts and environments for a new property
  const setupPropertyEnvironments = async (propertyId: string) => {
    try {
      console.log('Setting up hosts and environments for property:', propertyId);
      
      // Create the Adobe Managed host
      const hostResponse = await createHost(propertyId);
      const hostId = hostResponse.data.id;
      console.log('Created host:', hostId);
      
      // Create environments
      const environments = [
        {
          name: 'Development Environment',
          stage: 'development' as const,
          path: '/development'
        },
        {
          name: 'Staging Environment',
          stage: 'staging' as const,
          path: '/staging'
        },
        {
          name: 'Production Environment',
          stage: 'production' as const,
          path: '/production'
        }
      ];
      
      for (const env of environments) {
        await createEnvironment(
          propertyId,
          hostId,
          env.name,
          env.stage,
          true, // archive
          'pass12345', // archive passphrase
          env.path
        );
        console.log(`Created ${env.stage} environment`);
      }
      
      console.log('Successfully set up all environments');
      
    } catch (err: any) {
      console.error('Error setting up property environments:', err);
      // Don't throw the error, just log it
      // This way, the extension installation can still proceed
    }
  };

  // Update the handlePropertyChange function to set up environments for new properties
  const handlePropertyChange = async (propertyId: string) => {
    setSelectedPropertyId(propertyId);
    // Store the selected property ID in local storage to persist the selection
    localStorage.setItem('selectedPropertyId', propertyId);
    setSelectedExtensions(new Set());
    setInstallationResults({ success: [], failed: [] });
    
    // Refresh the extensions list for the selected property
    try {
      setLoading(true);
      const availableExtensions = await getAvailableExtensions(propertyId);
      setExtensions(availableExtensions);
      
      // Check if this is a new property that needs setup
      if (availableExtensions.length === 0) {
        console.log('Property has no extensions. Setting up environments...');
        await setupPropertyEnvironments(propertyId);
        console.log('Property has no extensions. Showing SDK configuration dialog...');
        setPendingPropertyId(propertyId);
        setShowSdkConfigDialog(true);
      }
    } catch (err) {
      console.error('Error refreshing extensions for property:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleTabChange = (tabId: React.Key) => {
    setActiveTab(tabId.toString());
    setSelectedExtensions(new Set());
    setSearchQuery('');
  };

  const handleExtensionSelect = (extensionId: string, isSelected: boolean) => {
    // Don't allow selecting already installed extensions
    if (isSelected && isExtensionInstalled(extensionId)) {
      console.warn(`Extension ${extensionId} is already installed on this property.`);
      return;
    }
    
    const newSelectedExtensions = new Set(selectedExtensions);
    
    if (isSelected) {
      newSelectedExtensions.add(extensionId);
    } else {
      newSelectedExtensions.delete(extensionId);
    }
    
    setSelectedExtensions(newSelectedExtensions);
  };

  const handleInstallSingle = async (extensionId: string) => {
    if (!selectedPropertyId) return;
    
    // Check if the extension is already installed
    if (isExtensionInstalled(extensionId)) {
      console.warn(`Extension ${extensionId} is already installed on this property.`);
      setInstallationResults(prev => ({
        ...prev,
        failed: [...prev.failed, { 
          id: extensionId, 
          error: 'Extension is already installed on this property' 
        }]
      }));
      return;
    }
    
    try {
      setInstallingExtensions(prev => new Set(prev).add(extensionId));
      
      // Get delegate descriptor ID
      let delegateDescriptorId = '';
      let extensionPackageId = '';
      
      // Special case for Adobe Experience Platform Web SDK
      if (extensionId === 'EP9b2d0d56e6f54e59b8eeea740ab515a3') {
        delegateDescriptorId = "adobe-alloy::extensionConfiguration::config";
        extensionPackageId = extensionId;
      } else if (extensionId === 'EX602574b0cb4a432dbbbc616b0d0759d7') {
        // Use the exact values from the JSON example
        delegateDescriptorId = "gcoe-adobe-client-data-layer::extensionConfiguration::config";
        extensionPackageId = "EP6e4c031a8b7640d7ac3fab013fa28b17";
      } else {
        // For other extensions, try to get the delegate descriptor ID from the extension package
        try {
          const extensionPackage = await getExtensionPackage(extensionId);
          if (extensionPackage?.data?.attributes) {
            // Try to get the configuration delegate descriptor
            const delegates = extensionPackage.data.attributes.delegate_descriptor_ids || [];
            // Look for a configuration delegate
            delegateDescriptorId = delegates.find((id: string) => id.includes('::configuration::')) || 
                                  delegates.find((id: string) => id.includes('::config')) || 
                                  (delegates.length > 0 ? delegates[0] : '');
            extensionPackageId = extensionId;
          }
        } catch (err) {
          console.warn(`Could not fetch extension package details for ${extensionId}:`, err);
        }
        
        // If we couldn't get a delegate descriptor ID, use a default format
        if (!delegateDescriptorId) {
          const allExtensions = [...extensions, ...catalogExtensions];
          const extensionToInstall = allExtensions.find(ext => ext.id === extensionId);
          delegateDescriptorId = `${extensionToInstall?.attributes?.name || extensionId}::extensionConfiguration::config`;
          extensionPackageId = extensionId;
        }
      }
      
      console.log(`Using delegate descriptor ID: ${delegateDescriptorId}`);
      console.log(`Using extension package ID: ${extensionPackageId}`);
      
      // Default settings with instances
      let settings: any = {
        instances: [
          {
            name: "Default Instance",
            enabled: true,
            configuration: {}
          }
        ]
      };
      
      // Special settings for specific extensions
      if (extensionId === 'EP9b2d0d56e6f54e59b8eeea740ab515a3') {
        // Web SDK settings
        settings.instances[0] = {
          name: sdkConfigParams.instanceName || "alloy",
          sandbox: sdkConfigParams.sandbox || "",
          edgeConfigId: sdkConfigParams.edgeConfigId || "",
          stagingSandbox: sdkConfigParams.stagingSandbox || sdkConfigParams.sandbox || "",
          developmentSandbox: sdkConfigParams.developmentSandbox || sdkConfigParams.sandbox || "",
          stagingEdgeConfigId: sdkConfigParams.stagingEdgeConfigId || sdkConfigParams.edgeConfigId || "",
          developmentEdgeConfigId: sdkConfigParams.developmentEdgeConfigId || sdkConfigParams.edgeConfigId || ""
        };
        settings.components = {
          eventMerge: sdkConfigParams.eventMerge
        };
      } else if (extensionId === 'EX602574b0cb4a432dbbbc616b0d0759d7') {
        // Adobe Client Data Layer settings - use the exact format from the JSON example
        // This extension is special as it uses EX ID (extension) but needs EP ID (extension package) for installation
        const acdlSettings = {
          dataLayerName: defaultExtensionParams.dataLayerName || 'adobeDataLayer',
          injectLibrary: true
        };
        
        console.log("Installing Adobe Client Data Layer with custom configuration");
        
        // Use the exact structure based on the JSON payload
        settings = acdlSettings;
      }
      
      console.log(`Installing extension ${extensionId} to property ${selectedPropertyId}`);
      
      // If this is the Adobe Client Data Layer, use the extension package ID instead of the extension ID
      const useExtensionId = extensionId === 'EX602574b0cb4a432dbbbc616b0d0759d7' 
        ? extensionPackageId 
        : extensionId;
        
      console.log(`Using ID for installation: ${useExtensionId}`);
      
      await installExtension(
        selectedPropertyId, 
        useExtensionId, 
        settings,
        delegateDescriptorId,
        true // enabled
      );
      
      setInstallationResults(prev => ({
        ...prev,
        success: [...prev.success, extensionId]
      }));
      
      // Refresh the property extensions after successful installation
      const updatedExtensions = await getAvailableExtensions(selectedPropertyId);
      setExtensions(updatedExtensions);
      
    } catch (err: any) {
      console.error(`Error installing extension ${extensionId}:`, err);
      // Log detailed error information
      console.error("Error details:", JSON.stringify({
        extensionId,
        errorMessage: err.message,
        errorStack: err.stack,
        errorResponse: err.response ? {
          status: err.response.status,
          data: err.response.data
        } : 'No response data'
      }, null, 2));
      
      setInstallationResults(prev => ({
        ...prev,
        failed: [...prev.failed, { id: extensionId, error: err.message || 'Installation failed' }]
      }));
    } finally {
      setInstallingExtensions(prev => {
        const newSet = new Set(prev);
        newSet.delete(extensionId);
        return newSet;
      });
    }
  };

  const handleInstallSelected = async () => {
    setShowConfirmDialog(false);
    
    if (!selectedPropertyId || selectedExtensions.size === 0) return;
    
    const results = { success: [] as string[], failed: [] as { id: string; error: string }[] };
    
    // Convert Set to Array before iterating
    const extensionsToInstall = Array.from(selectedExtensions);
    const allExtensions = [...extensions, ...catalogExtensions];
    
    // Filter out already installed extensions
    const extensionsToActuallyInstall = extensionsToInstall.filter(id => !isExtensionInstalled(id));
    
    // Add already installed extensions to failed results
    const alreadyInstalledExtensions = extensionsToInstall.filter(id => isExtensionInstalled(id));
    alreadyInstalledExtensions.forEach(id => {
      results.failed.push({
        id,
        error: 'Extension is already installed on this property'
      });
    });
    
    for (const extensionId of extensionsToActuallyInstall) {
      try {
        setInstallingExtensions(prev => new Set(prev).add(extensionId));
        
        // Get delegate descriptor ID
        let delegateDescriptorId = '';
        
        // Special case for Adobe Experience Platform Web SDK
        if (extensionId === 'EP9b2d0d56e6f54e59b8eeea740ab515a3') {
          delegateDescriptorId = "adobe-alloy::extensionConfiguration::config";
        } else if (extensionId === 'EX602574b0cb4a432dbbbc616b0d0759d7') {
          delegateDescriptorId = "gcoe-adobe-client-data-layer::extensionConfiguration::config";
        } else {
          // For other extensions, try to get the delegate descriptor ID from the extension package
          try {
            const extensionPackage = await getExtensionPackage(extensionId);
            if (extensionPackage && extensionPackage.attributes) {
              // Try to get the configuration delegate descriptor
              const delegates = extensionPackage.attributes.delegate_descriptor_ids || [];
              // Look for a configuration delegate
              delegateDescriptorId = delegates.find((id: string) => id.includes('::configuration::')) || 
                                    delegates.find((id: string) => id.includes('::config')) || 
                                    (delegates.length > 0 ? delegates[0] : '');
            }
          } catch (err) {
            console.warn(`Could not fetch extension package details for ${extensionId}:`, err);
          }
          
          // If we couldn't get a delegate descriptor ID, use a default format
          if (!delegateDescriptorId) {
            const extensionToInstall = allExtensions.find(ext => ext.id === extensionId);
            delegateDescriptorId = `${extensionToInstall?.attributes?.name || extensionId}::extensionConfiguration::config`;
          }
        }
        
        console.log(`Using delegate descriptor ID: ${delegateDescriptorId}`);
        
        // Default settings with instances
        const settings: any = {
          instances: [
            {
              name: "Default Instance",
              enabled: true,
              configuration: {}
            }
          ]
        };
        
        // Special case for Web SDK - use the SDK config params if available
        if (extensionId === 'EP9b2d0d56e6f54e59b8eeea740ab515a3') {
          settings.instances[0] = {
            name: sdkConfigParams.instanceName || "alloy",
            sandbox: sdkConfigParams.sandbox || "",
            edgeConfigId: sdkConfigParams.edgeConfigId || "",
            stagingSandbox: sdkConfigParams.stagingSandbox || sdkConfigParams.sandbox || "",
            developmentSandbox: sdkConfigParams.developmentSandbox || sdkConfigParams.sandbox || "",
            stagingEdgeConfigId: sdkConfigParams.stagingEdgeConfigId || sdkConfigParams.edgeConfigId || "",
            developmentEdgeConfigId: sdkConfigParams.developmentEdgeConfigId || sdkConfigParams.edgeConfigId || ""
          };
          settings.components = {
            eventMerge: sdkConfigParams.eventMerge
          };
        }
        
        await installExtension(
          selectedPropertyId, 
          extensionId, 
          settings,
          delegateDescriptorId,
          true // enabled
        );
        
        results.success.push(extensionId);
      } catch (err: any) {
        console.error(`Error installing extension ${extensionId}:`, err);
        results.failed.push({ 
          id: extensionId, 
          error: err.message || 'Installation failed' 
        });
      } finally {
        setInstallingExtensions(prev => {
          const newSet = new Set(prev);
          newSet.delete(extensionId);
          return newSet;
        });
      }
    }
    
    setInstallationResults(results);
    setShowResultsDialog(true);
    
    // Refresh the property extensions after installation
    if (results.success.length > 0) {
      const updatedExtensions = await getAvailableExtensions(selectedPropertyId);
      setExtensions(updatedExtensions);
    }
  };

  // Calculate pagination
  const totalPages = Math.ceil(filteredExtensions.length / ITEMS_PER_PAGE);
  const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
  const endIndex = Math.min(startIndex + ITEMS_PER_PAGE, filteredExtensions.length);
  const currentExtensions = filteredExtensions.slice(startIndex, endIndex);

  // Add a refresh button for properties
  const handleRefreshProperties = async () => {
    try {
      setLoading(true);
      
      // Get updated properties list
      const propertiesList = await getProperties();
      if (propertiesList.length === 0) {
        throw new Error('No properties found. Please create a property first.');
      }
      
      setProperties(propertiesList);
      
      // If the currently selected property doesn't exist anymore, select the first one
      if (!propertiesList.find(p => p.id === selectedPropertyId)) {
        setSelectedPropertyId(propertiesList[0].id);
      }
      
    } catch (err: any) {
      console.error('Error refreshing properties:', err);
      setError(err.message || 'Failed to refresh properties');
    } finally {
      setLoading(false);
    }
  };

  // Add a refresh button for extensions
  const handleRefreshExtensions = async () => {
    try {
      setLoading(true);
      
      if (activeTab === 'catalog') {
        // Refresh the extension catalog
        const catalog = await getExtensionCatalog();
        setCatalogExtensions(catalog);
      } else if (activeTab === 'property' && selectedPropertyId) {
        // Refresh the property extensions
        const availableExtensions = await getAvailableExtensions(selectedPropertyId);
        setExtensions(availableExtensions);
      }
      
      // Clear any selected extensions
      setSelectedExtensions(new Set());
      setInstallationResults({ success: [], failed: [] });
      
    } catch (err: any) {
      console.error('Error refreshing extensions:', err);
      setError(err.message || 'Failed to refresh extensions');
    } finally {
      setLoading(false);
    }
  };

  // Update the installDefaultExtension function to set up environments first
  const installDefaultExtension = async (propertyId: string, configParams: any) => {
    try {
      console.log('Setting up property environments...');
      await setupPropertyEnvironments(propertyId);
      
      console.log('Installing default extensions for new property');
      
      // Default extension ID for Adobe Experience Platform Web SDK
      const defaultExtensionId = 'EP9b2d0d56e6f54e59b8eeea740ab515a3';
      
      // Use the correct delegate descriptor ID for Adobe Experience Platform Web SDK
      const delegateDescriptorId = "adobe-alloy::extensionConfiguration::config";
      
      console.log(`Using delegate descriptor ID for default extension: ${delegateDescriptorId}`);
      
      // Create settings with instances using the provided configuration
      const settings = {
        instances: [
          {
            name: configParams.instanceName || "alloy",
            sandbox: configParams.sandbox || "",
            edgeConfigId: configParams.edgeConfigId || "",
            stagingSandbox: configParams.stagingSandbox || configParams.sandbox || "",
            developmentSandbox: configParams.developmentSandbox || configParams.sandbox || "",
            stagingEdgeConfigId: configParams.stagingEdgeConfigId || configParams.edgeConfigId || "",
            developmentEdgeConfigId: configParams.developmentEdgeConfigId || configParams.edgeConfigId || ""
          }
        ],
        components: {
          eventMerge: configParams.eventMerge
        }
      };
      
      // Install the default extension
      await installExtension(
        propertyId, 
        defaultExtensionId, 
        settings,
        delegateDescriptorId,
        true // enabled
      );
      
      console.log('Default extension installed successfully');
      
      // Refresh the property extensions after installation
      const updatedExtensions = await getAvailableExtensions(propertyId);
      setExtensions(updatedExtensions);
      
    } catch (err: any) {
      console.error('Error installing default extension:', err);
    }
  };

  // Handle SDK config form submission
  const handleSdkConfigSubmit = async () => {
    setShowSdkConfigDialog(false);
    
    if (!pendingPropertyId) return;
    
    try {
      setLoading(true);
      await installDefaultExtension(pendingPropertyId, sdkConfigParams);
    } catch (err) {
      console.error('Error installing SDK extension:', err);
    } finally {
      setLoading(false);
      setPendingPropertyId('');
    }
  };

  // Check if the Web SDK is already installed
  const isWebSdkInstalled = (): boolean => {
    // Check if the extension with ID EP9b2d0d56e6f54e59b8eeea740ab515a3 is already installed
    return extensions.some(ext => 
      ext.relationships?.extension_package?.data?.id === 'EP9b2d0d56e6f54e59b8eeea740ab515a3'
    );
  };

  // Show SDK config dialog manually
  const handleShowSdkConfig = () => {
    setPendingPropertyId(selectedPropertyId);
    setShowSdkConfigDialog(true);
  };

  // Quick search for Web SDK
  const findWebSdk = () => {
    setActiveTab('catalog');
    setSearchQuery('Experience Platform Web SDK');
    // Reset to first page to ensure the extension is visible
    setCurrentPage(1);
  };

  // Add a function to install both default extensions
  const handleInstallDefaultExtensions = async () => {
    setShowDefaultExtensionsDialog(false);
    
    if (!selectedPropertyId) return;
    
    const extensionIds = [
      'EX602574b0cb4a432dbbbc616b0d0759d7',
      'EP9b2d0d56e6f54e59b8eeea740ab515a3' // Adobe Experience Platform Web SDK
    ];
    
    // Start progress tracking
    setInstallationProgress({
      total: extensionIds.length,
      current: 0,
      message: 'Preparing to install default extensions...'
    });
    setShowProgressDialog(true);
    
    const results = { success: [] as string[], failed: [] as { id: string; error: string }[] };
    
    // Filter out already installed extensions
    const extensionsToInstall = extensionIds.filter(id => !isExtensionInstalled(id));
    
    // Add already installed extensions to failed results
    const alreadyInstalledExtensions = extensionIds.filter(id => isExtensionInstalled(id));
    alreadyInstalledExtensions.forEach(id => {
      results.failed.push({
        id,
        error: 'Extension is already installed on this property'
      });
    });
    
    setInstallationProgress(prev => ({
      ...prev,
      message: `Found ${extensionsToInstall.length} extensions to install...`
    }));
    
    // Install each extension sequentially
    for (let i = 0; i < extensionsToInstall.length; i++) {
      const extensionId = extensionsToInstall[i];
      
      try {
        setInstallingExtensions(prev => new Set(prev).add(extensionId));
        setInstallationProgress(prev => ({
          ...prev,
          current: i,
          message: `Installing extension ${i + 1} of ${extensionsToInstall.length}...`
        }));
        
        // Get delegate descriptor ID
        let delegateDescriptorId = '';
        let extensionPackageId = '';
        
        // Special case for specific extensions
        if (extensionId === 'EP9b2d0d56e6f54e59b8eeea740ab515a3') {
          delegateDescriptorId = "adobe-alloy::extensionConfiguration::config";
          extensionPackageId = extensionId;
        } else if (extensionId === 'EX602574b0cb4a432dbbbc616b0d0759d7') {
          // Use the values from the JSON example
          delegateDescriptorId = "gcoe-adobe-client-data-layer::extensionConfiguration::config";
          extensionPackageId = "EP6e4c031a8b7640d7ac3fab013fa28b17";
        } else {
          // For other extensions, try to get the delegate descriptor ID
          try {
            const extensionPackage = await getExtensionPackage(extensionId);
            if (extensionPackage && extensionPackage.attributes) {
              const delegates = extensionPackage.attributes.delegate_descriptor_ids || [];
              delegateDescriptorId = delegates.find((id: string) => id.includes('::configuration::')) || 
                                    delegates.find((id: string) => id.includes('::config')) || 
                                    (delegates.length > 0 ? delegates[0] : '');
              extensionPackageId = extensionId;
            }
          } catch (err) {
            console.warn(`Could not fetch extension package details for ${extensionId}:`, err);
          }
          
          // If we couldn't get a delegate descriptor ID, use a default format
          if (!delegateDescriptorId) {
            const allExtensions = [...extensions, ...catalogExtensions];
            const extensionToInstall = allExtensions.find(ext => ext.id === extensionId);
            delegateDescriptorId = `${extensionToInstall?.attributes?.name || extensionId}::extensionConfiguration::config`;
            extensionPackageId = extensionId;
          }
        }
        
        console.log(`Using delegate descriptor ID: ${delegateDescriptorId}`);
        console.log(`Using extension package ID: ${extensionPackageId}`);
        
        // Default settings with instances
        let settings: any = {
          instances: [
            {
              name: "Default Instance",
              enabled: true,
              configuration: {}
            }
          ]
        };
        
        // Special settings for specific extensions
        if (extensionId === 'EP9b2d0d56e6f54e59b8eeea740ab515a3') {
          // Web SDK settings
          settings.instances[0] = {
            name: sdkConfigParams.instanceName || "alloy",
            sandbox: sdkConfigParams.sandbox || "",
            edgeConfigId: sdkConfigParams.edgeConfigId || "",
            stagingSandbox: sdkConfigParams.stagingSandbox || sdkConfigParams.sandbox || "",
            developmentSandbox: sdkConfigParams.developmentSandbox || sdkConfigParams.sandbox || "",
            stagingEdgeConfigId: sdkConfigParams.stagingEdgeConfigId || sdkConfigParams.edgeConfigId || "",
            developmentEdgeConfigId: sdkConfigParams.developmentEdgeConfigId || sdkConfigParams.edgeConfigId || ""
          };
          settings.components = {
            eventMerge: sdkConfigParams.eventMerge
          };
        } else if (extensionId === 'EX602574b0cb4a432dbbbc616b0d0759d7') {
          // Adobe Client Data Layer settings - parse settings from the JSON example
          // This extension is special as it uses EX ID (extension) but needs EP ID (extension package) for installation
          const acdlSettings = {
            dataLayerName: defaultExtensionParams.dataLayerName || 'adobeDataLayer',
            injectLibrary: true
          };
          
          console.log("Installing Adobe Client Data Layer with custom configuration");
          
          // Use the exact structure based on the JSON payload
          settings = acdlSettings;
        }
        
        console.log(`Installing extension ${extensionId} to property ${selectedPropertyId}`);
        
        // If this is the Adobe Client Data Layer, use the extension package ID instead of the extension ID
        const useExtensionId = extensionId === 'EX602574b0cb4a432dbbbc616b0d0759d7' 
          ? extensionPackageId 
          : extensionId;
          
        console.log(`Using ID for batch installation: ${useExtensionId}`);
        
        await installExtension(
          selectedPropertyId, 
          useExtensionId, 
          settings,
          delegateDescriptorId,
          true // enabled
        );
        
        results.success.push(extensionId);
      } catch (err: any) {
        console.error(`Error installing extension ${extensionId}:`, err);
        
        // Log detailed error information
        console.error("Batch installation error details:", JSON.stringify({
          extensionId,
          errorMessage: err.message,
          errorStack: err.stack,
          errorResponse: err.response ? {
            status: err.response.status,
            data: err.response.data
          } : 'No response data'
        }, null, 2));
        
        results.failed.push({ 
          id: extensionId, 
          error: err.message || 'Installation failed' 
        });
      } finally {
        setInstallingExtensions(prev => {
          const newSet = new Set(prev);
          newSet.delete(extensionId);
          return newSet;
        });
      }
    }
    
    // Update progress to show completion
    setInstallationProgress(prev => ({
      ...prev,
      current: extensionsToInstall.length,
      message: 'Installation complete!'
    }));
    
    // Close progress dialog after 1.5 seconds
    setTimeout(() => {
      setShowProgressDialog(false);
      setInstallationResults(results);
      setShowResultsDialog(true);
    }, 1500);
    
    // Refresh the property extensions after installation
    if (results.success.length > 0) {
      const updatedExtensions = await getAvailableExtensions(selectedPropertyId);
      setExtensions(updatedExtensions);
    }
  };

  // Show dialog for default extensions configuration
  const handleShowDefaultExtensionsDialog = () => {
    setPendingPropertyId(selectedPropertyId);
    setShowDefaultExtensionsDialog(true);
  };

  // Function to find and select the most recently created property
  const selectLatestProperty = () => {
    if (properties.length === 0) return;
    
    // For demonstration, we'll assume the most recently created property 
    // is the one with the highest ID or last in the array
    // In a real app, you might want to sort by creation date if available
    const newestProperty = [...properties].sort((a, b) => {
      // If we have creation dates, use those
      const aCreated = a.attributes.created_at ? new Date(a.attributes.created_at).getTime() : 0;
      const bCreated = b.attributes.created_at ? new Date(b.attributes.created_at).getTime() : 0;
      
      if (aCreated && bCreated) return bCreated - aCreated;
      
      // Otherwise, fall back to ID sorting - assuming higher IDs are newer
      return b.id.localeCompare(a.id);
    })[0];
    
    console.log('Selecting newest property:', newestProperty.id);
    setSelectedPropertyId(newestProperty.id);
  };

  // Update the useEffect to check localStorage for previously selected property
  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const newPropertyId = urlParams.get('newPropertyId');
    const savedPropertyId = localStorage.getItem('selectedPropertyId');
    
    if (newPropertyId && properties.some(p => p.id === newPropertyId)) {
      console.log('Setting property ID from URL parameter:', newPropertyId);
      setSelectedPropertyId(newPropertyId);
      // Save to localStorage for persistence
      localStorage.setItem('selectedPropertyId', newPropertyId);
      // Clean up the URL
      window.history.replaceState({}, document.title, window.location.pathname);
    } else if (savedPropertyId && properties.some(p => p.id === savedPropertyId)) {
      // Use the saved property ID if it exists and is valid
      console.log('Setting property ID from localStorage:', savedPropertyId);
      setSelectedPropertyId(savedPropertyId);
    } else if (properties.length > 0 && !selectedPropertyId) {
      // If no property is selected but we have properties, select the latest one
      selectLatestProperty();
    }
  }, [properties]);

  if (loading && properties.length === 0) {
    return (
      <View padding="size-300" width="100%">
        <Flex alignItems="center" justifyContent="center" height="size-3000">
          <ProgressCircle size="L" isIndeterminate aria-label="Loading extensions" />
        </Flex>
      </View>
    );
  }

  if (error && properties.length === 0) {
    return (
      <View padding="size-300" width="100%">
        <Heading level={2}>Extensions</Heading>
        <Divider size="S" />
        <Text UNSAFE_style={{ color: 'rgb(215, 55, 63)' }}>{error}</Text>
      </View>
    );
  }

  const selectedProperty = properties.find(p => p.id === selectedPropertyId);

  return (
    <View padding="size-300" width="100%">
      <Heading level={2}>Extensions Catalog</Heading>
      <Divider size="S" />
    
      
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

      {/* Default Extensions button */}
      <Flex direction="row" gap="size-100" marginY="size-200">
        <Button 
          variant="cta" 
          onPress={handleShowDefaultExtensionsDialog}
          isDisabled={!selectedPropertyId}
        >
          Install Default Extensions
        </Button>
      </Flex>

      
      
      
      
      <Divider size="S" marginY="size-300" />
      
      {/* Tabs for Extension Views */}
      <Tabs>
        <TabList>
          <TabItem key="property">Property Extensions</TabItem>
        </TabList>
        <TabPanels>
          <TabItem key="property">
            <Content marginY="size-200">
              <Heading level={3}>Installed Extensions</Heading>
              <Text>View and manage extensions installed in your property:</Text>
            </Content>
            
            {/* Extensions list will show here */}
            {loading ? (
              <Flex alignItems="center" justifyContent="center" height="size-3000">
                <ProgressCircle size="M" isIndeterminate aria-label="Loading extensions" />
              </Flex>
            ) : extensions.length > 0 ? (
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
                      <th style={{ padding: '10px', textAlign: 'left' }}>Extension Name</th>
                      <th style={{ padding: '10px', textAlign: 'left' }}>Version</th>
                      <th style={{ padding: '10px', textAlign: 'left' }}>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {extensions.map(extension => (
                      <tr key={extension.id} style={{ 
                        borderBottom: '1px solid var(--spectrum-global-color-gray-200)'
                      }}>
                        <td style={{ padding: '10px' }}>{extension.attributes.display_name || extension.attributes.name}</td>
                        <td style={{ padding: '10px' }}>{extension.attributes.version}</td>
                        <td style={{ padding: '10px' }}>
                          <Text UNSAFE_style={{ color: extension.attributes.enabled ? 'green' : 'red' }}>
                            {extension.attributes.enabled ? 'Enabled' : 'Disabled'}
                          </Text>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <View marginY="size-300" padding="size-300" UNSAFE_style={{ border: '1px dashed var(--spectrum-global-color-gray-300)', borderRadius: '4px' }}>
                <Text>No extensions installed for this property. Click "Setup Property" to install default extensions.</Text>
              </View>
            )}
            
            <Flex direction="row" marginY="size-300" justifyContent="space-between">
              <Text>Total: {extensions.length} installed extensions</Text>
              <Button 
                variant="primary"
                onPress={handleRefreshExtensions}
                isDisabled={loading}
              >
                Refresh Extensions
              </Button>
            </Flex>
          </TabItem>
        </TabPanels>
      </Tabs>
      
      {/* Confirmation Dialog */}
      <DialogContainer onDismiss={() => setShowConfirmDialog(false)}>
        {showConfirmDialog && (
          <Dialog>
            <Heading>Confirm Extension Installation</Heading>
            <Divider />
            <Content>
              <Heading level={3} marginBottom="size-100">Target Property</Heading>
              <Text>Name: <strong>{selectedProperty?.attributes.name}</strong></Text>
              <Text>ID: <strong>{selectedPropertyId}</strong></Text>
              <Text>Platform: <strong>{selectedProperty?.attributes.platform}</strong></Text>
              <Text marginBottom="size-200">Development: <strong>{selectedProperty?.attributes.development ? 'Yes' : 'No'}</strong></Text>
              
              <Heading level={3} marginBottom="size-100">Extensions to Install</Heading>
              <Text>You are about to install {selectedExtensions.size} extension{selectedExtensions.size !== 1 ? 's' : ''}:</Text>
              <ul>
                {Array.from(selectedExtensions).map(id => {
                  const allExtensions = [...extensions, ...catalogExtensions];
                  const ext = allExtensions.find(e => e.id === id);
                  return (
                    <li key={id}>
                      {ext?.attributes.display_name || ext?.attributes.name || id}
                    </li>
                  );
                })}
              </ul>
              <Text marginTop="size-200">
                Extensions will be installed to the property using the endpoint:
                <Text UNSAFE_style={{ fontFamily: 'monospace', backgroundColor: '#f0f0f0', padding: '4px' }}>
                  https://reactor.adobe.io/properties/{selectedPropertyId}/extensions
                </Text>
              </Text>
            </Content>
            <ButtonGroup>
              <Button variant="secondary" onPress={() => setShowConfirmDialog(false)}>
                Cancel
              </Button>
              <Button variant="cta" onPress={handleInstallSelected}>
                Install Extensions
              </Button>
            </ButtonGroup>
          </Dialog>
        )}
      </DialogContainer>
      
      {/* Results Dialog */}
      <DialogContainer onDismiss={() => setShowResultsDialog(false)}>
        {showResultsDialog && (
          <Dialog>
            <Heading>Installation Results</Heading>
            <Divider />
            <Content>
              <Text marginBottom="size-200">
                Property: <strong>{selectedProperty?.attributes.name}</strong> (ID: {selectedPropertyId})
              </Text>
              
              {installationResults.success.length > 0 && (
                <View marginBottom="size-200">
                  <Heading level={4}>Successfully installed ({installationResults.success.length}):</Heading>
                  <ul style={{ marginLeft: '20px' }}>
                    {installationResults.success.map(id => {
                      // Find extension in combined list of extensions and catalog
                      const allExtensions = [...extensions, ...catalogExtensions];
                      const extension = allExtensions.find(ext => ext.id === id);
                      return (
                        <li key={id}>
                          {extension ? extension.attributes.display_name || extension.attributes.name : id}
                        </li>
                      );
                    })}
                  </ul>
                </View>
              )}
              
              {installationResults.failed.length > 0 && (
                <View>
                  <Heading level={4}>Failed to install ({installationResults.failed.length}):</Heading>
                  <ul style={{ marginLeft: '20px' }}>
                    {installationResults.failed.map(item => {
                      // Find extension in combined list of extensions and catalog
                      const allExtensions = [...extensions, ...catalogExtensions];
                      const extension = allExtensions.find(ext => ext.id === item.id);
                      return (
                        <li key={item.id}>
                          {extension ? extension.attributes.display_name || extension.attributes.name : item.id}: 
                          <Text UNSAFE_style={{ color: 'rgb(215, 55, 63)' }}>{item.error}</Text>
                        </li>
                      );
                    })}
                  </ul>
                </View>
              )}
              
              {/* Add Summary Page Link */}
              <Flex direction="row" gap="size-100" marginTop="size-300" justifyContent="center">
                <Link to="/summary" style={{ textDecoration: 'none' }}>
                  <Button variant="primary">View Complete Summary</Button>
                </Link>
              </Flex>
            </Content>
            <ButtonGroup>
              <Button variant="secondary" onPress={() => setShowResultsDialog(false)}>Close</Button>
            </ButtonGroup>
          </Dialog>
        )}
      </DialogContainer>
      
      {/* SDK Configuration Dialog */}
      <DialogContainer onDismiss={() => setShowSdkConfigDialog(false)}>
        {showSdkConfigDialog && (
          <Dialog width="size-6000">
            <Heading>Configure Adobe Experience Platform Web SDK</Heading>
            <Divider />
            <Content>
              <Text>
                Please provide the required configuration parameters for the Adobe Experience Platform Web SDK extension:
              </Text>
              
              <View backgroundColor="gray-50" padding="size-200" marginY="size-200" borderRadius="medium">
                <Heading level={4}>Where to find these values:</Heading>
                <Text>1. <strong>Sandbox</strong>: In Adobe Experience Platform, go to the sandbox switcher in the top-right corner.</Text>
                <Text>2. <strong>Edge Configuration ID</strong>: In Adobe Experience Platform, go to Datastreams and select or create a datastream. The ID is shown in the datastream details.</Text>
                <Text>3. <strong>Staging/Development Sandbox</strong>: Use these if you have separate sandboxes for staging and development environments.</Text>
                <Text>4. <strong>Staging/Development Edge Config ID</strong>: Use these if you have separate datastreams for staging and development environments.</Text>
              </View>
              
              <Form maxWidth="size-6000" marginTop="size-200">
                <TextField
                  label="Instance Name"
                  value={sdkConfigParams.instanceName}
                  onChange={(value) => setSdkConfigParams({...sdkConfigParams, instanceName: value})}
                  placeholder="alloy"
                  description="The name of the SDK instance (default: alloy). This is used when calling the SDK in your code."
                />
                <TextField
                  label="Production Sandbox"
                  value={sdkConfigParams.sandbox}
                  onChange={(value) => setSdkConfigParams({...sdkConfigParams, sandbox: value})}
                  placeholder="prod"
                  description="The Adobe Experience Platform production sandbox name (e.g., prod)"
                  isRequired
                />
                <TextField
                  label="Production Edge Configuration ID"
                  value={sdkConfigParams.edgeConfigId}
                  onChange={(value) => setSdkConfigParams({...sdkConfigParams, edgeConfigId: value})}
                  placeholder="e.g., 03adbb5d-6504-4f01-8617-f93a88ab8e85"
                  description="The Production Datastream ID from Adobe Experience Platform (UUID format)"
                  isRequired
                />
                <TextField
                  label="Staging Sandbox"
                  value={sdkConfigParams.stagingSandbox}
                  onChange={(value) => setSdkConfigParams({...sdkConfigParams, stagingSandbox: value})}
                  placeholder="Same as Production Sandbox if not specified"
                  description="The staging sandbox name (optional, leave empty to use the same as Production Sandbox)"
                />
                <TextField
                  label="Staging Edge Configuration ID"
                  value={sdkConfigParams.stagingEdgeConfigId}
                  onChange={(value) => setSdkConfigParams({...sdkConfigParams, stagingEdgeConfigId: value})}
                  placeholder="Same as Production Edge Config ID if not specified"
                  description="The Staging Datastream ID (optional, leave empty to use the same as Production Edge Config ID)"
                />
                <TextField
                  label="Development Sandbox"
                  value={sdkConfigParams.developmentSandbox}
                  onChange={(value) => setSdkConfigParams({...sdkConfigParams, developmentSandbox: value})}
                  placeholder="Same as Production Sandbox if not specified"
                  description="The development sandbox name (optional, leave empty to use the same as Production Sandbox)"
                />
                <TextField
                  label="Development Edge Configuration ID"
                  value={sdkConfigParams.developmentEdgeConfigId}
                  onChange={(value) => setSdkConfigParams({...sdkConfigParams, developmentEdgeConfigId: value})}
                  placeholder="Same as Production Edge Config ID if not specified"
                  description="The Development Datastream ID (optional, leave empty to use the same as Production Edge Config ID)"
                />
                <Checkbox
                  isSelected={sdkConfigParams.eventMerge}
                  onChange={(value) => setSdkConfigParams({...sdkConfigParams, eventMerge: value})}
                >
                  Enable Event Merge
                </Checkbox>
              </Form>
            </Content>
            <ButtonGroup>
              <Button variant="secondary" onPress={() => setShowSdkConfigDialog(false)}>
                Cancel
              </Button>
              <Button 
                variant="cta" 
                onPress={handleSdkConfigSubmit}
                isDisabled={!sdkConfigParams.sandbox || !sdkConfigParams.edgeConfigId}
              >
                Install SDK
              </Button>
            </ButtonGroup>
          </Dialog>
        )}
      </DialogContainer>
      
      {/* Default Extensions Configuration Dialog */}
      <DialogContainer onDismiss={() => setShowDefaultExtensionsDialog(false)}>
        {showDefaultExtensionsDialog && (
          <Dialog width="size-6000">
            <Heading>Setup Default Extensions</Heading>
            <Divider />
            <Content>
              <Text>
                You are about to set up property <strong>{selectedProperty?.attributes.name}</strong> with the following:
              </Text>
              
              <ul>
                <li>Adobe Client Data Layer (ID: EX602574b0cb4a432dbbbc616b0d0759d7)</li>
                <li>Adobe Experience Platform Web SDK (ID: EP9b2d0d56e6f54e59b8eeea740ab515a3)</li>
              </ul>
              
              <View backgroundColor="gray-50" padding="size-200" marginY="size-200" borderRadius="medium">
                <Heading level={4}>Configuration</Heading>
                <Text>Please provide the required parameters for the extensions:</Text>
              </View>
              
              <Form maxWidth="size-6000" marginTop="size-200">
                <Heading level={4}>Adobe Client Data Layer Configuration</Heading>
                <TextField
                  label="Data Layer Name"
                  value={defaultExtensionParams.dataLayerName}
                  onChange={(value) => setDefaultExtensionParams({...defaultExtensionParams, dataLayerName: value})}
                  placeholder="adobeDataLayer"
                  description="The name of the data layer object to use (default: 'adobeDataLayer')"
                  isRequired
                />
                
                <Heading level={4} marginTop="size-300">Web SDK Configuration</Heading>
                <TextField
                  label="Instance Name"
                  value={sdkConfigParams.instanceName}
                  onChange={(value) => setSdkConfigParams({...sdkConfigParams, instanceName: value})}
                  placeholder="alloy"
                  description="The name of the Web SDK instance (default: 'alloy')"
                  isRequired
                />
                <TextField
                  label="Sandbox"
                  value={sdkConfigParams.sandbox}
                  onChange={(value) => setSdkConfigParams({...sdkConfigParams, sandbox: value})}
                  placeholder="prod"
                  description="The Adobe Experience Platform sandbox to use"
                  isRequired
                />
                <TextField
                  label="Edge Configuration ID"
                  value={sdkConfigParams.edgeConfigId}
                  onChange={(value) => setSdkConfigParams({...sdkConfigParams, edgeConfigId: value})}
                  description="The Edge Configuration ID to use"
                  isRequired
                />
                <Checkbox
                  isSelected={sdkConfigParams.eventMerge}
                  onChange={(isSelected) => setSdkConfigParams({...sdkConfigParams, eventMerge: isSelected})}
                  marginTop="size-200"
                >
                  Enable Event Merge
                </Checkbox>
              </Form>
            </Content>
            <ButtonGroup>
              <Button variant="secondary" onPress={() => setShowDefaultExtensionsDialog(false)}>
                Cancel
              </Button>
              <Button 
                variant="cta" 
                onPress={handleInstallDefaultExtensions}
                isDisabled={!defaultExtensionParams.dataLayerName || !sdkConfigParams.sandbox || !sdkConfigParams.edgeConfigId}
              >
                Install Default Extensions
              </Button>
            </ButtonGroup>
          </Dialog>
        )}
      </DialogContainer>
      
      {/* Installation Progress Dialog */}
      <DialogContainer onDismiss={() => {}} isDismissable={false}>
        {showProgressDialog && (
          <Dialog width="size-4600">
            <Heading>Installing Extensions</Heading>
            <Divider />
            <Content>
              <Text>{installationProgress.message}</Text>
              <ProgressBar
                label="Installation Progress"
                value={installationProgress.current}
                maxValue={installationProgress.total}
                marginTop="size-200"
                marginBottom="size-200"
              />
              <Text>
                {installationProgress.current} of {installationProgress.total} extensions installed
              </Text>
            </Content>
          </Dialog>
        )}
      </DialogContainer>
    </View>
  );
};

export default ExtensionList; 