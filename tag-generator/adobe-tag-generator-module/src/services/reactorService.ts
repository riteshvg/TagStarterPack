import axios from 'axios';
import { getStoredAuthToken, getStoredApiKey, getStoredOrgId } from './authService';
import { Property, Extension } from '../types/reactor';

// Using proxy URL to avoid CORS issues
const REACTOR_API_URL = '/reactor';

// Create axios instance with default headers
const reactorApi = axios.create({
  baseURL: REACTOR_API_URL,
  headers: {
    'Content-Type': 'application/vnd.api+json',
    'Accept': 'application/vnd.api+json;revision=1'
  }
});

// Add request interceptor to add auth token to each request
reactorApi.interceptors.request.use((config) => {
  const token = getStoredAuthToken();
  const apiKey = getStoredApiKey();
  const orgId = getStoredOrgId();
  
  // Set headers exactly as in the curl example
  if (token) {
    config.headers['Authorization'] = `Bearer ${token}`;
  }
  
  if (apiKey) {
    config.headers['x-api-key'] = apiKey;
  }
  
  if (orgId) {
    config.headers['x-gw-ims-org-id'] = orgId;
  }
  
  // Ensure content type and accept headers are set correctly
  config.headers['Content-Type'] = 'application/vnd.api+json';
  config.headers['Accept'] = 'application/vnd.api+json;revision=1';
  
  return config;
});

// Companies API
export const getCompanies = async () => {
  try {
    const response = await reactorApi.get('/companies');
    return response.data;
  } catch (error) {
    console.error('Error fetching companies:', error);
    throw error;
  }
};

// Properties API
export const createProperty = async (
  companyId: string, 
  name: string, 
  platform: string = 'web', 
  domains: string[] = [],
  development: boolean = false
): Promise<Property> => {
  try {
    console.log('Creating property with:', { companyId, name, platform, domains, development });
    
    const payload = {
      data: {
        attributes: {
          name,
          domains,
          platform,
          development
        },
        type: 'properties'
      }
    };
    
    console.log('Request payload:', JSON.stringify(payload, null, 2));
    
    const response = await reactorApi.post(`/companies/${companyId}/properties`, payload);
    
    console.log('Property created successfully:', response.data);
    return response.data.data;
  } catch (error) {
    console.error('Error creating property:', error);
    throw error;
  }
};

export const getProperties = async (): Promise<Property[]> => {
  try {
    // First get the companies
    const companiesResponse = await getCompanies();
    const companies = companiesResponse.data || [];
    
    if (companies.length === 0) {
      console.error('No companies found');
      return [];
    }
    
    // Use the first company to get properties
    const companyId = companies[0].id;
    console.log(`Fetching properties for company: ${companyId}`);
    
    let allProperties: Property[] = [];
    let nextPage: string | null = `/companies/${companyId}/properties?page[size]=100`;
    
    // Loop through all pages
    while (nextPage) {
      console.log(`Fetching properties page: ${nextPage}`);
      const response: any = await reactorApi.get(nextPage);
      
      // Add properties from this page to our collection
      if (response.data && response.data.data) {
        allProperties = [...allProperties, ...response.data.data];
      }
      
      // Check if there's another page
      nextPage = null;
      if (response.data.links && response.data.links.next) {
        // Extract the path from the full URL
        const nextUrl: string = response.data.links.next;
        const urlPath: string = nextUrl.replace(/^https?:\/\/[^\/]+/, '');
        nextPage = urlPath.replace(REACTOR_API_URL, '');
      }
      
      console.log(`Fetched ${response.data.data.length} properties, total so far: ${allProperties.length}`);
    }
    
    console.log(`Properties fetched: ${allProperties.length} total properties for company ${companyId}`);
    return allProperties;
  } catch (error) {
    console.error('Error fetching properties:', error);
    throw error;
  }
};

// Extensions API
export const getAvailableExtensions = async (propertyId: string): Promise<Extension[]> => {
  try {
    console.log(`Fetching available extensions for property: ${propertyId}`);
    
    let allExtensions: Extension[] = [];
    let nextPage: string | null = `/properties/${propertyId}/extensions?page[size]=100`;
    
    // Loop through all pages
    while (nextPage) {
      console.log(`Fetching extension page: ${nextPage}`);
      const response: any = await reactorApi.get(nextPage);
      
      // Add extensions from this page to our collection
      if (response.data && response.data.data) {
        allExtensions = [...allExtensions, ...response.data.data];
      }
      
      // Check if there's another page
      nextPage = null;
      if (response.data.links && response.data.links.next) {
        // Extract the path from the full URL
        const nextUrl: string = response.data.links.next;
        const urlPath: string = nextUrl.replace(/^https?:\/\/[^\/]+/, '');
        nextPage = urlPath.replace(REACTOR_API_URL, '');
      }
      
      console.log(`Fetched ${response.data.data.length} extensions, total so far: ${allExtensions.length}`);
    }
    
    console.log(`Available extensions fetched: ${allExtensions.length} total extensions for property ${propertyId}`);
    return allExtensions;
  } catch (error) {
    console.error('Error fetching available extensions:', error);
    throw error;
  }
};

export const installExtension = async (
  propertyId: string,
  extensionPackageId: string,
  settings: any = {
    instances: [
      {
        name: "Default Instance",
        enabled: true,
        configuration: {}
      }
    ]
  },
  delegateDescriptorId: string = '',
  enabled: boolean = true
): Promise<Extension> => {
  try {
    console.log(`Installing extension package ${extensionPackageId} for property ${propertyId}`);
    
    // Prepare settings - ensure it's a string if it's an object
    const settingsValue = typeof settings === 'object' 
      ? JSON.stringify(settings) 
      : settings;
    
    const payload = {
      data: {
        attributes: {
          delegate_descriptor_id: delegateDescriptorId,
          enabled: enabled,
          settings: settingsValue
        },
        relationships: {
          property: {
            data: {
              id: propertyId,
              type: 'properties'
            },
            links: {
              related: `https://reactor.adobe.io/properties/${propertyId}`
            }
          },
          extension_package: {
            data: {
              id: extensionPackageId,
              type: 'extension_packages'
            },
            links: {
              related: `https://reactor.adobe.io/extension_packages/${extensionPackageId}`
            }
          },
          updated_with_extension_package: {
            data: {
              id: extensionPackageId,
              type: 'extension_packages'
            },
            links: {
              related: `https://reactor.adobe.io/extension_packages/${extensionPackageId}`
            }
          }
        },
        type: 'extensions'
      }
    };
    
    console.log('Extension installation payload:', JSON.stringify(payload, null, 2));
    console.log('Installation URL:', `/properties/${propertyId}/extensions`);
    
    const response = await reactorApi.post(`/properties/${propertyId}/extensions`, payload);
    
    console.log('Extension installed successfully:', response.data);
    return response.data.data;
  } catch (error) {
    console.error('Error installing extension:', error);
    throw error;
  }
};

export const getExtensionCatalog = async (): Promise<Extension[]> => {
  try {
    console.log('Fetching extension catalog');
    
    let allExtensions: Extension[] = [];
    let nextPage: string | null = '/extension_packages?page[size]=100';
    
    // Loop through all pages
    while (nextPage) {
      console.log(`Fetching extension page: ${nextPage}`);
      const response: any = await reactorApi.get(nextPage);
      
      // Add extensions from this page to our collection
      if (response.data && response.data.data) {
        allExtensions = [...allExtensions, ...response.data.data];
      }
      
      // Check if there's another page
      nextPage = null;
      if (response.data.links && response.data.links.next) {
        // Extract the path from the full URL
        const nextUrl: string = response.data.links.next;
        const urlPath: string = nextUrl.replace(/^https?:\/\/[^\/]+/, '');
        nextPage = urlPath.replace(REACTOR_API_URL, '');
      }
      
      console.log(`Fetched ${response.data.data.length} extensions, total so far: ${allExtensions.length}`);
    }
    
    console.log(`Extension catalog fetched: ${allExtensions.length} total extensions`);
    return allExtensions;
  } catch (error) {
    console.error('Error fetching extension catalog:', error);
    throw error;
  }
};

export const getExtensionPackage = async (extensionPackageId: string): Promise<any> => {
  try {
    console.log(`Fetching extension package details for: ${extensionPackageId}`);
    const response = await reactorApi.get(`/extension_packages/${extensionPackageId}`);
    console.log('Extension package details:', response.data);
    return response.data.data;
  } catch (error) {
    console.error('Error fetching extension package details:', error);
    throw error;
  }
};

// Function to install default extensions for a newly created property
export const installDefaultExtensions = async (propertyId: string): Promise<void> => {
  try {
    console.log(`Installing default extensions for property ${propertyId}`);
    
    // List of default extension package IDs to install
    const defaultExtensionIds = [
      'EP9b2d0d56e6f54e59b8eeea740ab515a3' // Core extension
    ];
    
    // Install each default extension
    for (const extensionId of defaultExtensionIds) {
      try {
        console.log(`Installing default extension ${extensionId} for property ${propertyId}`);
        
        // Get extension package details to find the delegate descriptor ID
        let delegateDescriptorId = '';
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
          delegateDescriptorId = `${extensionId}::extensionConfiguration::config`;
        }
        
        // Default empty settings
        const settings = {};
        
        await installExtension(
          propertyId,
          extensionId,
          settings,
          delegateDescriptorId,
          true // enabled
        );
        
        console.log(`Successfully installed default extension ${extensionId} for property ${propertyId}`);
      } catch (err) {
        console.error(`Error installing default extension ${extensionId}:`, err);
        // Continue with other extensions even if one fails
      }
    }
    
    console.log(`Completed installing default extensions for property ${propertyId}`);
  } catch (error) {
    console.error('Error installing default extensions:', error);
    throw error;
  }
};

export const createHost = async (propertyId: string, name: string = 'Adobe Managed', type: string = 'akamai') => {
  try {
    const response = await reactorApi.post(`/properties/${propertyId}/hosts`, {
      data: {
        attributes: {
          name,
          type_of: type
        },
        type: 'hosts'
      }
    });

    return response.data;
  } catch (error) {
    console.error('Error creating host:', error);
    throw error;
  }
};

// Setup property with default configuration (host)
export const setupPropertyDefaults = async (propertyId: string): Promise<any> => {
  try {
    console.log(`Setting up default configuration for property ${propertyId}`);
    
    // Create default Adobe Managed host
    console.log(`Creating default host for property ${propertyId}`);
    const hostResponse = await createHost(propertyId, 'Adobe Managed', 'akamai');
    console.log('Host created successfully');
    
    const hostId = hostResponse.data.id;
    
    // Create default environments
    console.log('Creating default environments for property');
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
    
    const createdEnvironments = [];
    
    for (const env of environments) {
      try {
        console.log(`Creating ${env.stage} environment: ${env.name}`);
        const envResponse = await createEnvironment(
          propertyId,
          hostId,
          env.name,
          env.stage,
          true, // archive
          'pass12345', // archive passphrase
          env.path
        );
        console.log(`Created ${env.stage} environment:`, envResponse);
        createdEnvironments.push(envResponse.data);
      } catch (envError) {
        console.error(`Error creating ${env.stage} environment:`, envError);
        // Continue with other environments even if one fails
      }
    }
    
    return {
      host: hostResponse.data,
      environments: createdEnvironments
    };
  } catch (error) {
    console.error('Error setting up property defaults:', error);
    throw error;
  }
};

export const createEnvironment = async (
  propertyId: string, 
  hostId: string,
  name: string,
  stage: 'development' | 'staging' | 'production',
  archive: boolean = true,
  archivePassphrase: string = 'pass12345',
  path: string = ''
) => {
  try {
    const response = await reactorApi.post(`/properties/${propertyId}/environments`, {
      data: {
        attributes: {
          name,
          archive,
          archive_passphrase: archivePassphrase,
          path: path || `/${stage}`,
          stage
        },
        relationships: {
          host: {
            data: {
              id: hostId,
              type: 'hosts'
            }
          }
        },
        type: 'environments'
      }
    });

    return response.data;
  } catch (error) {
    console.error('Error creating environment:', error);
    throw error;
  }
};

// Get hosts for a property
export const getHosts = async (propertyId: string) => {
  try {
    console.log(`Fetching hosts for property: ${propertyId}`);
    const response = await reactorApi.get(`/properties/${propertyId}/hosts`);
    console.log('Hosts fetched successfully:', response.data);
    return response.data.data;
  } catch (error) {
    console.error('Error fetching hosts:', error);
    throw error;
  }
};

// Get environments for a property
export const getEnvironments = async (propertyId: string) => {
  try {
    console.log(`Fetching environments for property: ${propertyId}`);
    const response = await reactorApi.get(`/properties/${propertyId}/environments`);
    console.log('Environments fetched successfully:', response.data);
    return response.data.data;
  } catch (error) {
    console.error('Error fetching environments:', error);
    throw error;
  }
};

// Get data elements for a property
export const getDataElements = async (propertyId: string) => {
  try {
    console.log(`Fetching data elements for property: ${propertyId}`);
    const response = await reactorApi.get(`/properties/${propertyId}/data_elements`);
    console.log('Data elements fetched successfully:', response.data);
    return response.data.data;
  } catch (error) {
    console.error('Error fetching data elements:', error);
    throw error;
  }
}; 