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

// Lightweight credentials validation: verifies headers (Bearer, x-api-key, org id)
export const validateReactorCredentials = async (): Promise<{ ok: boolean; reason?: string }> => {
  try {
    // Use a cheap endpoint; '/companies' is fine and aligns with our flow
    await reactorApi.get('/companies');
    return { ok: true };
  } catch (err: any) {
    const status = err?.response?.status;
    const detail = err?.response?.data?.errors?.[0]?.detail || err?.response?.data?.errors?.[0]?.title || err?.message;
    if (status === 401) return { ok: false, reason: 'Access token is invalid or expired' };
    if (status === 403) return { ok: false, reason: 'API key or organization permissions are invalid' };
    if (status === 400) return { ok: false, reason: 'Bad request. Verify organization id (x-gw-ims-org-id)' };
    return { ok: false, reason: detail || 'Credentials validation failed' };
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
  } catch (error: any) {
    console.error('Error creating property:', error);
    // Map 409 to a clearer message if the detail indicates a naming conflict
    const status = error?.response?.status;
    const detail = error?.response?.data?.errors?.[0]?.detail || '';
    if (status === 409) {
      if (typeof detail === 'string' && detail.toLowerCase().includes('name')) {
        const msg = new Error('Property Already Exists');
        (msg as any).response = error.response;
        throw msg;
      }
    }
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

// Helper: get extensions currently installed on a property
const getInstalledExtensions = async (propertyId: string): Promise<Extension[]> => {
  // Same endpoint as getAvailableExtensions, which returns installed extensions
  return await getAvailableExtensions(propertyId);
};

// Helper: build a set of installed extension package IDs for fast lookup
const getInstalledExtensionPackageIdSet = async (propertyId: string): Promise<Set<string>> => {
  const installed = await getInstalledExtensions(propertyId);
  const set = new Set<string>();
  for (const ext of installed) {
    const pkgId = (ext as any)?.relationships?.extension_package?.data?.id;
    if (pkgId) set.add(pkgId);
  }
  return set;
};

// Helper: find an extension package by human-friendly name in the public catalog (fuzzy match)
export const findExtensionPackageByName = async (name: string): Promise<any | null> => {
  const catalog = await getExtensionCatalog();
  const target = name.toLowerCase().trim();

  // 1) exact title/name match
  let match = catalog.find((item: any) => {
    const attrs = item?.attributes || {};
    const title = (attrs.title || attrs.name || '').toString().toLowerCase();
    return title === target;
  });
  if (match) return match;

  // 2) inclusive contains match (handles minor wording differences)
  match = catalog.find((item: any) => {
    const attrs = item?.attributes || {};
    const title = (attrs.title || attrs.name || '').toString().toLowerCase();
    return title.includes(target);
  });
  if (match) return match;

  // 3) token-based heuristic: ensure all tokens appear in the title
  const tokens = target.split(/\s+/).filter(Boolean);
  match = catalog.find((item: any) => {
    const attrs = item?.attributes || {};
    const title = (attrs.title || attrs.name || '').toString().toLowerCase();
    return tokens.every(t => title.includes(t));
  });
  if (match) return match;

  // 4) heuristic for common aliases (e.g., drop vendor prefix or match key phrases)
  const heuristics: string[] = [];
  // e.g., "Adobe Experience Platform Web SDK" -> "experience platform web sdk", "web sdk", "experience platform sdk"
  heuristics.push(target.replace(/^adobe\s+/, ''));
  if (target.includes('web sdk')) {
    heuristics.push('web sdk');
    heuristics.push('platform web sdk');
    heuristics.push('experience platform web sdk');
  }
  if (target.includes('client data layer')) {
    heuristics.push('client data layer');
    heuristics.push('data layer');
  }

  for (const h of heuristics) {
    match = catalog.find((item: any) => {
      const attrs = item?.attributes || {};
      const title = (attrs.title || attrs.name || '').toString().toLowerCase();
      return title.includes(h);
    });
    if (match) return match;
  }

  // 5) last resort: log a sample of catalog titles to help diagnose
  try {
    console.warn('[Catalog lookup] Could not resolve package by name:', name);
    const sample = (catalog || []).slice(0, 10).map((it: any) => ({ id: it?.id, title: it?.attributes?.title || it?.attributes?.name }));
    console.warn('[Catalog sample]', sample);
  } catch {}

  return null;
};

export const getExtensionPackageIdByName = async (name: string): Promise<string | null> => {
  const pkg = await findExtensionPackageByName(name);
  return pkg?.id || null;
};

// Property-specific catalog fetch (IDs can vary per property)
export const fetchExtensionCatalog = async (propertyId: string): Promise<any[]> => {
  try {
    console.log(`Fetching extension catalog for property: ${propertyId}`);
    let allPackages: any[] = [];
    let nextPage: string | null = `/properties/${propertyId}/extension_packages?page[size]=100`;
    while (nextPage) {
      const response: any = await reactorApi.get(nextPage);
      if (response.data && response.data.data) {
        allPackages = [...allPackages, ...response.data.data];
      }
      nextPage = null;
      if (response.data.links && response.data.links.next) {
        const nextUrl: string = response.data.links.next;
        const urlPath: string = nextUrl.replace(/^https?:\/\/[^\/]+/, '');
        nextPage = urlPath.replace(REACTOR_API_URL, '');
      }
    }
    console.log(`Fetched ${allPackages.length} extension packages for property ${propertyId}`);
    return allPackages;
  } catch (error: any) {
    const status = error?.response?.status;
    if (status === 404 || status === 400) {
      console.warn('Property-scoped extension catalog not available; falling back to global /extension_packages');
      const globalCatalog = await getExtensionCatalog();
      return globalCatalog as any[];
    }
    console.error('Error fetching property extension catalog:', error);
    throw error;
  }
};

export const fetchInstalledExtensions = async (propertyId: string): Promise<Extension[]> => {
  return await getAvailableExtensions(propertyId);
};

export function findExtensionPackage(catalog: any[], searchName: string): any | null {
  const target = (searchName || '').toLowerCase().trim();
  if (!target) return null;
  const titleOf = (item: any) => {
    const attrs = item?.attributes || {};
    return (attrs.display_name || attrs.title || attrs.name || '').toString().toLowerCase();
  };
  let match = catalog.find((it) => titleOf(it) === target);
  if (match) return match;
  match = catalog.find((it) => titleOf(it).includes(target));
  if (match) return match;
  const tokens = target.split(/\s+/).filter(Boolean);
  match = catalog.find((it) => {
    const t = titleOf(it);
    return tokens.every((tok) => t.includes(tok));
  });
  if (match) return match;
  const aliasMap: Record<string, string[]> = {
    'adobe experience platform web sdk': ['web sdk', 'aep web sdk', 'alloy', 'platform web sdk', 'experience platform web sdk'],
    'adobe client data layer': ['client data layer', 'acdl', 'adobe acdl']
  };
  const aliases = aliasMap[target] || [];
  for (const alias of aliases) {
    match = catalog.find((it) => titleOf(it).includes(alias));
    if (match) return match;
  }
  return null;
}

export function isExtensionInstalled(installedExtensions: Extension[], packageId: string): boolean {
  return installedExtensions.some((ext: any) => ext?.relationships?.extension_package?.data?.id === packageId);
}

export function buildDelegateDescriptorId(extensionPackage: any): string {
  const attrs = extensionPackage?.attributes || {};
  const delegates: string[] = attrs.delegate_descriptor_ids || [];
  const configLike =
    delegates.find((id: string) => id.includes('::configuration::')) ||
    delegates.find((id: string) => id.includes('::config')) ||
    delegates[0];
  if (configLike) return configLike;
  const pkgName = (attrs.name || extensionPackage?.id || 'pkg').toString();
  return `${pkgName}::extensionConfiguration::config`;
}

export async function waitForExtensionProcessing(extensionId: string, maxAttempts = 10, delayMs = 1000): Promise<any> {
  for (let i = 0; i < maxAttempts; i++) {
    const resp = await reactorApi.get(`/extensions/${extensionId}`);
    const ext = resp?.data?.data;
    const status = ext?.attributes?.status;
    if (!status || status !== 'pending') return ext;
    await new Promise((res) => setTimeout(res, delayMs));
  }
  throw new Error(`Timeout waiting for extension ${extensionId} to finish processing`);
}

function buildSettingsVariants(extensionName: string, baseSettings: any) {
  const isWebSdk = (extensionName || '').toLowerCase().includes('web sdk');
  const flat = typeof baseSettings === 'object' ? JSON.stringify(baseSettings) : baseSettings;

  // Default instances wrapper (for extensions that want instances with configuration)
  const defaultInstances = {
    instances: [
      {
        name: baseSettings?.instanceName || 'Default Instance',
        enabled: true,
        configuration: baseSettings || {}
      }
    ]
  };

  // Web SDK often requires instances without nested configuration, fields at item level
  const webSdkInstances = {
    instances: [
      {
        name: baseSettings?.instanceName || 'alloy',
        sandbox: baseSettings?.sandbox || 'prod',
        edgeConfigId: baseSettings?.edgeConfigId || '',
        stagingSandbox: baseSettings?.stagingSandbox || baseSettings?.sandbox,
        developmentSandbox: baseSettings?.developmentSandbox || baseSettings?.sandbox,
        stagingEdgeConfigId: baseSettings?.stagingEdgeConfigId || baseSettings?.edgeConfigId,
        developmentEdgeConfigId: baseSettings?.developmentEdgeConfigId || baseSettings?.edgeConfigId,
        eventMerge: baseSettings?.eventMerge
      }
    ]
  };

  const instancesWrapped = JSON.stringify(isWebSdk ? webSdkInstances : defaultInstances);

  return { flat, instancesWrapped };
}

export async function installExtensionByName(
  propertyId: string,
  extensionName: string,
  settings: any = {}
): Promise<any> {
  const catalog = await fetchExtensionCatalog(propertyId);
  const pkg = findExtensionPackage(catalog, extensionName);
  if (!pkg) {
    console.error(`Extension "${extensionName}" not found in catalog`);
    try {
      console.log('Available extensions in catalog:', catalog.map((p: any) => ({
        name: p?.attributes?.name,
        display_name: p?.attributes?.display_name,
        id: p?.id
      })));
    } catch {}
    throw new Error('Extension package not found in catalog');
  }

  const packageId = pkg.id;
  const installed = await fetchInstalledExtensions(propertyId);
  if (isExtensionInstalled(installed, packageId)) {
    console.log(`Extension "${extensionName}" (${packageId}) already installed, checking revision status...`);
    const existingExt = installed.find((e: any) => e?.relationships?.extension_package?.data?.id === packageId);
    if (existingExt) {
      // Check if extension needs revision
      const attrs = existingExt.attributes as any;
      const isDirty = attrs?.dirty;
      const revisionNumber = attrs?.revision_number || 0;
      
      if (isDirty === false || revisionNumber > 0) {
        console.log(`Extension "${extensionName}" is already revised (revision_number: ${revisionNumber})`);
        return existingExt;
      } else {
        // Extension exists but needs revision
        console.log(`Extension "${extensionName}" needs revision, revising now...`);
        try {
          const revisedExt = await reviseResource('extensions', existingExt.id);
          console.log(`✓ Extension "${extensionName}" revised successfully`);
          return revisedExt;
        } catch (reviseError: any) {
          console.warn(`⚠ Failed to revise extension "${extensionName}": ${reviseError.message}`);
          return existingExt;
        }
      }
    }
    return existingExt;
  }

  const delegateDescriptorId = buildDelegateDescriptorId(pkg);
  const { flat, instancesWrapped } = buildSettingsVariants(extensionName, settings);
  const makePayload = (settingsValue: any) => ({
    data: {
      attributes: {
        delegate_descriptor_id: delegateDescriptorId,
        enabled: true,
        settings: settingsValue
      },
      relationships: {
        extension_package: {
          data: { id: packageId, type: 'extension_packages' }
        }
      },
      type: 'extensions'
    }
  });

  console.log(`Installing "${extensionName}" with package ${packageId} and delegate ${delegateDescriptorId}`);
  try {
    // First attempt: flat settings (works for many packages like Web SDK)
    const response = await reactorApi.post(`/properties/${propertyId}/extensions`, makePayload(flat));
    const installedExt = response?.data?.data;
    console.log(`Successfully installed extension "${extensionName}" (${installedExt?.id})`);
    
    // Wait for extension processing
    let processedExt = installedExt;
    try {
      processedExt = await waitForExtensionProcessing(installedExt.id);
    } catch {
      processedExt = installedExt;
    }
    
    // Small delay to ensure extension is fully ready before revision
    await new Promise(resolve => setTimeout(resolve, 500));
    
    // Revise extension immediately (required before adding to library)
    console.log(`[Extension] Attempting to revise extension: ${processedExt.id} (${extensionName})`);
    console.log(`[Extension] PATCH URL will be: /extensions/${processedExt.id}`);
    try {
      const revisedExt = await reviseResource('extensions', processedExt.id);
      
      // Verify revision succeeded
      const revisionNumber = revisedExt.attributes?.revision_number || 0;
      const dirty = revisedExt.attributes?.dirty;
      
      console.log(`[Extension] ✓ Extension "${extensionName}" revised successfully`);
      console.log(`[Extension]   Extension ID: ${processedExt.id}`);
      console.log(`[Extension]   Revision number: ${revisionNumber}, Dirty: ${dirty}`);
      
      if (dirty === true) {
        console.warn(`[Extension] ⚠ WARNING: Extension is still dirty after revision!`);
      }
      
      return revisedExt;
    } catch (reviseError: any) {
      console.error(`[Extension] ✗ FAILED to revise extension "${extensionName}":`, reviseError.message);
      if (reviseError.response) {
        console.error(`[Extension]   Response status: ${reviseError.response.status}`);
        console.error(`[Extension]   Response data:`, JSON.stringify(reviseError.response.data, null, 2));
      }
      console.warn(`[Extension]   The extension may need manual revision before adding to library`);
      // Return original extension - revision can happen later
      return processedExt;
    }
  } catch (err: any) {
    // If Reactor returns 409 but we cannot find the package installed, retry once after a short delay
    if (err?.response?.status === 409) {
      const detail = err?.response?.data?.errors?.[0]?.detail || 'Conflict';
      console.warn(`Install conflict for "${extensionName}": ${detail}. Verifying installation state...`);
      const recheck = await fetchInstalledExtensions(propertyId);
      const exists = isExtensionInstalled(recheck, packageId);
      if (exists) {
        console.log(`Extension "${extensionName}" (${packageId}) detected after conflict. Treating as installed.`);
        const foundExt = recheck.find((e: any) => e?.relationships?.extension_package?.data?.id === packageId);
        // Revise extension if found
        if (foundExt) {
          await new Promise(resolve => setTimeout(resolve, 500));
          console.log(`[Extension] Attempting to revise extension (found after conflict): ${foundExt.id} (${extensionName})`);
          try {
            const revisedExt = await reviseResource('extensions', foundExt.id);
            const dirty = revisedExt.attributes?.dirty;
            console.log(`[Extension] ✓ Extension "${extensionName}" revised successfully (dirty: ${dirty})`);
            return revisedExt;
          } catch (reviseError: any) {
            console.error(`[Extension] ✗ FAILED to revise extension "${extensionName}":`, reviseError.message);
            return foundExt;
          }
        }
        return foundExt;
      }
      // If server complains about missing instances, retry with instances-wrapped settings
      if (typeof detail === 'string' && detail.toLowerCase().includes('required properties: instances')) {
        console.warn('Retrying installation with instances-wrapped settings payload');
        try {
          const resp2 = await reactorApi.post(`/properties/${propertyId}/extensions`, makePayload(instancesWrapped));
          const installed2 = resp2?.data?.data;
          console.log(`Successfully installed extension (instances payload) "${extensionName}" (${installed2?.id})`);
          
          // Wait for extension processing
          let processed2 = installed2;
          try {
            processed2 = await waitForExtensionProcessing(installed2.id);
          } catch {
            processed2 = installed2;
          }
          
          // Revise extension immediately
          try {
            const revised2 = await reviseResource('extensions', processed2.id);
            console.log(`✓ Extension "${extensionName}" revised successfully`);
            return revised2;
          } catch (reviseError: any) {
            console.warn(`⚠ Failed to revise extension "${extensionName}": ${reviseError.message}`);
            return processed2;
          }
        } catch (e2: any) {
          // fall through to generic retry below
        }
      }
      // Retry once in case of eventual consistency
      await new Promise((res) => setTimeout(res, 1000));
      try {
        const response = await reactorApi.post(`/properties/${propertyId}/extensions`, makePayload(flat));
        const installedExt = response?.data?.data;
        console.log(`Successfully installed extension on retry "${extensionName}" (${installedExt?.id})`);
        
        // Wait for extension processing
        let processedRetry = installedExt;
        try {
          processedRetry = await waitForExtensionProcessing(installedExt.id);
        } catch {
          processedRetry = installedExt;
        }
        
        // Revise extension immediately
        try {
          const revisedRetry = await reviseResource('extensions', processedRetry.id);
          console.log(`✓ Extension "${extensionName}" revised successfully`);
          return revisedRetry;
        } catch (reviseError: any) {
          console.warn(`⚠ Failed to revise extension "${extensionName}": ${reviseError.message}`);
          return processedRetry;
        }
      } catch (retryErr: any) {
        // Final recheck before failing
        const finalCheck = await fetchInstalledExtensions(propertyId);
        const finalExists = isExtensionInstalled(finalCheck, packageId);
        if (finalExists) {
          console.log(`Extension "${extensionName}" (${packageId}) detected after retry. Treating as installed.`);
          const foundFinal = finalCheck.find((e: any) => e?.relationships?.extension_package?.data?.id === packageId);
          // Revise extension if found
          if (foundFinal) {
            try {
              const revisedFinal = await reviseResource('extensions', foundFinal.id);
              console.log(`✓ Extension "${extensionName}" revised successfully`);
              return revisedFinal;
            } catch (reviseError: any) {
              console.warn(`⚠ Failed to revise extension "${extensionName}": ${reviseError.message}`);
              return foundFinal;
            }
          }
          return foundFinal;
        }
        // As a last attempt, if original error indicated missing instances, try instances-wrapped now
        const d2 = retryErr?.response?.data?.errors?.[0]?.detail || '';
        if (typeof d2 === 'string' && d2.toLowerCase().includes('required properties: instances')) {
          console.warn('Final attempt with instances-wrapped settings due to missing instances requirement');
          const resp3 = await reactorApi.post(`/properties/${propertyId}/extensions`, makePayload(instancesWrapped));
          const installed3 = resp3?.data?.data;
          console.log(`Successfully installed extension (final instances payload) "${extensionName}" (${installed3?.id})`);
          
          // Wait for extension processing
          let processed3 = installed3;
          try {
            processed3 = await waitForExtensionProcessing(installed3.id);
          } catch {
            processed3 = installed3;
          }
          
          // Revise extension immediately
          try {
            const revised3 = await reviseResource('extensions', processed3.id);
            console.log(`✓ Extension "${extensionName}" revised successfully`);
            return revised3;
          } catch (reviseError: any) {
            console.warn(`⚠ Failed to revise extension "${extensionName}": ${reviseError.message}`);
            return processed3;
          }
        }
        throw retryErr;
      }
    }
    throw err;
  }
}

// Helper: determine a suitable delegate descriptor id from an extension package
const resolveDelegateDescriptorId = (extensionPackage: any): string => {
  if (extensionPackage && extensionPackage.attributes) {
    const delegates: string[] = extensionPackage.attributes.delegate_descriptor_ids || [];
    const configLike =
      delegates.find((id: string) => id.includes('::configuration::')) ||
      delegates.find((id: string) => id.includes('::config')) ||
      delegates[0];
    if (configLike) return configLike;
  }
  // Fallback to conventional id if not present
  return `${extensionPackage?.id || 'EP'}::extensionConfiguration::config`;
};

// Install desired extensions by name, skipping ones already installed
export const installDesiredExtensions = async (
  propertyId: string,
  desired: Array<{ name: string; settings?: any }>
): Promise<{ installed: string[]; skipped: string[]; errors: Array<{ name: string; error: string }> }> => {
  const results = { installed: [] as string[], skipped: [] as string[], errors: [] as Array<{ name: string; error: string }> };

  for (const { name, settings } of desired) {
    try {
      const outcome = await installExtensionByName(propertyId, name, settings ?? {});
      if (outcome?.id) {
        const status = outcome?.attributes?.status || 'installed';
        // Treat as installed regardless of pending/installed to keep UX simple
        results.installed.push(name);
      } else {
        results.skipped.push(name);
      }
    } catch (e: any) {
      const msg = e?.message || 'Unknown error';
      if (msg.toLowerCase().includes('already installed')) {
        results.skipped.push(name);
      } else {
        results.errors.push({ name, error: msg });
      }
    }
  }

  return results;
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
    const extension = response.data.data;
    
    console.log('[Extension] Extension installed successfully:', extension.id);
    
    // Small delay to ensure extension is fully ready before revision
    await new Promise(resolve => setTimeout(resolve, 500));
    
    // Revise extension immediately (required before adding to library)
    console.log(`[Extension] Attempting to revise extension: ${extension.id}`);
    console.log(`[Extension] PATCH URL will be: /extensions/${extension.id}`);
    try {
      const revisedExtension = await reviseResource('extensions', extension.id);
      
      // Verify revision succeeded
      const revisionNumber = revisedExtension.attributes?.revision_number || 0;
      const dirty = revisedExtension.attributes?.dirty;
      
      console.log('[Extension] ✓ Extension revised successfully');
      console.log(`[Extension]   Extension ID: ${extension.id}`);
      console.log(`[Extension]   Revision number: ${revisionNumber}, Dirty: ${dirty}`);
      
      if (dirty === true) {
        console.warn(`[Extension] ⚠ WARNING: Extension is still dirty after revision!`);
      }
      
      return revisedExtension;
    } catch (reviseError: any) {
      console.error(`[Extension] ✗ FAILED to revise extension:`, reviseError.message);
      if (reviseError.response) {
        console.error(`[Extension]   Response status: ${reviseError.response.status}`);
        console.error(`[Extension]   Response data:`, JSON.stringify(reviseError.response.data, null, 2));
      }
      console.warn('[Extension]   The extension may need manual revision before adding to library');
      // Return original extension - revision can happen later
      return extension;
    }
  } catch (error: any) {
    console.error('Error installing extension:', error);
    
    // Handle specific error cases
    if (error.response?.status === 409) {
      const errorMessage = error.response?.data?.errors?.[0]?.detail || 
                          'Extension is already installed or there is a conflict';
      throw new Error(`Conflict: ${errorMessage}`);
    } else if (error.response?.status === 400) {
      const errorMessage = error.response?.data?.errors?.[0]?.detail || 
                          'Invalid request parameters';
      throw new Error(`Bad Request: ${errorMessage}`);
    } else if (error.response?.status === 422) {
      const errorMessage = error.response?.data?.errors?.[0]?.detail || 
                          'Validation failed';
      throw new Error(`Validation Error: ${errorMessage}`);
    }
    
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
export const installDefaultExtensions = async (
  propertyId: string,
  options?: { edgeConfigId?: string; dataLayerName?: string; sandbox?: string }
): Promise<void> => {
  try {
    console.log(`Installing default extensions for property ${propertyId}`);
    
    const desired: Array<{ name: string; settings?: any }> = [];
    // Only push ACDL if dataLayerName provided
    if (options?.dataLayerName) {
      desired.push({ name: 'Adobe Client Data Layer', settings: { dataLayerName: options.dataLayerName, injectLibrary: true } });
    }
    // Only push Web SDK if edge config provided
    if (options?.edgeConfigId) {
      desired.push({
        name: 'Adobe Experience Platform Web SDK',
        settings: {
          edgeConfigId: options.edgeConfigId,
          sandbox: options.sandbox || 'prod'
        }
      });
    }

    let result = { installed: [] as string[], skipped: [] as string[], errors: [] as Array<{ name: string; error: string }> };
    if (desired.length > 0) {
      // Install only when we have the required parameters
      result = await installDesiredExtensions(propertyId, desired);
    } else {
      console.log('No extension parameters provided; skipping ACDL/Web SDK installation. Core remains default.');
    }

    console.log('Default extension install results:', result);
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

// Fetch all rules for a property
export const getRules = async (propertyId: string) => {
  try {
    console.log(`Fetching rules for property: ${propertyId}`);
    const response = await reactorApi.get(`/properties/${propertyId}/rules`);
    console.log('Rules fetched successfully:', response.data);
    return response.data.data;
  } catch (error) {
    console.error('Error fetching rules:', error);
    throw error;
  }
};

// Fetch rule components (events, conditions, actions) for a rule
export const getRuleComponents = async (ruleId: string) => {
  try {
    console.log(`Fetching rule components for rule: ${ruleId}`);
    const response = await reactorApi.get(`/rules/${ruleId}/rule_components`);
    console.log('Rule components fetched successfully:', response.data);
    return response.data.data;
  } catch (error) {
    console.error('Error fetching rule components:', error);
    throw error;
  }
};

// Fetch libraries for a property
export const getLibraries = async (propertyId: string) => {
  try {
    console.log(`Fetching libraries for property: ${propertyId}`);
    const response = await reactorApi.get(`/properties/${propertyId}/libraries`);
    console.log('Libraries fetched successfully:', response.data);
    return response.data.data || [];
  } catch (error) {
    console.error('Error fetching libraries:', error);
    throw error;
  }
};

// Fetch builds for a library
export const getLibraryBuilds = async (libraryId: string) => {
  try {
    console.log(`Fetching builds for library: ${libraryId}`);
    const response = await reactorApi.get(`/libraries/${libraryId}/builds`);
    console.log('Library builds fetched successfully:', response.data);
    return response.data.data || [];
  } catch (error) {
    console.error('Error fetching library builds:', error);
    throw error;
  }
};

// Fetch a specific library by ID
export const getLibrary = async (libraryId: string) => {
  try {
    console.log(`Fetching library: ${libraryId}`);
    const response = await reactorApi.get(`/libraries/${libraryId}`);
    console.log('Library fetched successfully:', response.data);
    return response.data.data;
  } catch (error) {
    console.error('Error fetching library:', error);
    throw error;
  }
};

// ============================================================================
// DATA ELEMENTS API - Adobe Client Data Layer Extension
// ============================================================================

export interface DataElementConfig {
  name: string;
  type: 'computed-state' | 'size';
  path?: string;
  defaultValue?: string;
  enabled?: boolean;
  cleanText?: boolean;
  forceLowerCase?: boolean;
  storageDuration?: string | null;
  description?: string;
}

export interface DataElementCreationResult {
  created: Array<{ name: string; id: string }>;
  failed: Array<{ name: string; error: string }>;
  total: number;
}

// Get ACDL extension ID for a property
export const getACDLExtensionId = async (propertyId: string): Promise<string> => {
  try {
    console.log(`Finding Adobe Client Data Layer extension for property: ${propertyId}`);
    const extensions = await getAvailableExtensions(propertyId);
    
    // Search for ACDL extension by various naming patterns
    const acdlExtension = extensions.find((ext: any) => {
      const displayName = ext?.attributes?.display_name || '';
      const name = ext?.attributes?.name || '';
      const lowerDisplayName = displayName.toLowerCase();
      const lowerName = name.toLowerCase();
      
      return lowerDisplayName.includes('adobe client data layer') ||
             lowerDisplayName.includes('client data layer') ||
             lowerName.includes('client-data-layer') ||
             lowerName.includes('gcoe-adobe-client-data-layer');
    });
    
    if (!acdlExtension) {
      throw new Error('Adobe Client Data Layer extension is not installed on this property');
    }
    
    const extensionId = acdlExtension.id;
    console.log(`Found ACDL extension: ${extensionId}`);
    return extensionId;
  } catch (error) {
    console.error('Error finding ACDL extension:', error);
    throw error;
  }
};

// ============================================================================
// STEP 1 & 2: Extension Package Discovery and Data Element Type Discovery
// ============================================================================

export interface DataElementType {
  name: string;
  displayName: string;
  delegateDescriptorId: string;
  schema: any;
}

// Cache to store discovered types per extension
const extensionTypeCache = new Map<string, DataElementType[]>();

// Step 1: Enhanced extension package discovery
export const getExtensionPackageDetails = async (extensionPackageId: string): Promise<any> => {
  try {
    console.log(`[Discovery] Fetching extension package details: ${extensionPackageId}`);
    const response = await reactorApi.get(`/extension_packages/${extensionPackageId}`);
    const packageData = response.data.data;
    
    console.log(`[Discovery] Package name: ${packageData.attributes.name}`);
    console.log(`[Discovery] Package display name: ${packageData.attributes.display_name}`);
    console.log(`[Discovery] Data elements available: ${packageData.attributes.data_elements?.length || 0}`);
    
    return packageData;
  } catch (error: any) {
    console.error(`[Discovery] Error fetching extension package ${extensionPackageId}:`, error);
    const errorDetail = error.response?.data?.errors?.[0]?.detail || error.message;
    throw new Error(`Failed to fetch extension package: ${errorDetail}`);
  }
};

// Step 2: Discover all available data element types for an extension
export const discoverDataElementTypes = async (extensionId: string): Promise<DataElementType[]> => {
  try {
    console.log(`[Discovery] Starting data element type discovery for extension: ${extensionId}`);
    
    // Step 1: Get the extension to find its package relationship
    console.log(`[Discovery] Fetching extension details...`);
    const extResponse = await reactorApi.get(`/extensions/${extensionId}`);
    const extension = extResponse.data.data;
    
    // Get the extension package ID from the relationship
    const extensionPackageId = extension?.relationships?.updated_with_extension_package?.data?.id ||
                               extension?.relationships?.extension_package?.data?.id ||
                               extension?.relationships?.extension_package?.links?.related;
    
    if (!extensionPackageId) {
      throw new Error('Could not find extension package ID for extension');
    }
    
    // Extract package ID from URL if it's a link
    const packageId = extensionPackageId.includes('http') 
      ? extensionPackageId.split('/').pop() 
      : extensionPackageId;
    
    console.log(`[Discovery] Extension package ID: ${packageId}`);
    
    // Step 2: Get the package details
    const packageDetails = await getExtensionPackageDetails(packageId);
    const packageName = packageDetails.attributes.name;
    
    console.log(`[Discovery] Package name: ${packageName}`);
    console.log(`[Discovery] Package display name: ${packageDetails.attributes.display_name}`);
    
    // Step 3: Extract and format data element types from package attributes
    const dataElementTypes = packageDetails.attributes.data_elements || [];
    
    if (dataElementTypes.length === 0) {
      console.warn('[Discovery] No data element types found in extension package attributes.data_elements');
      
      // Fallback: Try to construct from delegate_descriptor_ids if available
      const delegateDescriptorIds = packageDetails.attributes.delegate_descriptor_ids || [];
      const dataElementDelegates = delegateDescriptorIds.filter((id: string) => 
        id.includes('dataElements')
      );
      
      if (dataElementDelegates.length > 0) {
        console.log('[Discovery] Found data element delegates in delegate_descriptor_ids, constructing types...');
        const constructedTypes: DataElementType[] = dataElementDelegates.map((delegateId: string) => {
          const parts = delegateId.split('::');
          const typeName = parts.length > 2 ? parts[2] : delegateId;
          return {
            name: typeName,
            displayName: typeName.replace(/-/g, ' ').replace(/\b\w/g, (l: string) => l.toUpperCase()),
            delegateDescriptorId: delegateId,
            schema: null
          };
        });
        console.log(`[Discovery] Constructed ${constructedTypes.length} types from delegate_descriptor_ids`);
        return constructedTypes;
      }
      
      return [];
    }
    
    // Format the discovered types
    const formattedTypes: DataElementType[] = dataElementTypes.map((de: any) => {
      const delegateDescriptorId = `${packageName}::dataElements::${de.name}`;
      return {
        name: de.name,
        displayName: de.display_name || de.name.replace(/-/g, ' ').replace(/\b\w/g, (l: string) => l.toUpperCase()),
        delegateDescriptorId: delegateDescriptorId,
        schema: de.schema || null
      };
    });
    
    console.log(`[Discovery] Discovered ${formattedTypes.length} data element types:`, formattedTypes.map(t => t.name));
    
    return formattedTypes;
  } catch (error: any) {
    console.error('[Discovery] Error discovering data element types:', error);
    throw error;
  }
};

// Step 3: Find matching data element type
export const findMatchingDataElementType = (
  availableTypes: DataElementType[],
  requestedType: string
): DataElementType | null => {
  const normalizedRequest = requestedType.toLowerCase();
  
  console.log(`[Matching] Looking for type matching: "${requestedType}"`);
  console.log(`[Matching] Available types:`, availableTypes.map(t => t.name));
  
  // Try exact name match first
  let match = availableTypes.find(t => t.name.toLowerCase() === normalizedRequest);
  if (match) {
    console.log(`[Matching] Found exact match: ${match.name}`);
    return match;
  }
  
  // Try matching by keywords
  if (normalizedRequest.includes('computed') || normalizedRequest.includes('state')) {
    match = availableTypes.find(t => 
      t.name.toLowerCase().includes('computed') ||
      t.name.toLowerCase().includes('state') ||
      t.displayName.toLowerCase().includes('computed')
    );
    if (match) {
      console.log(`[Matching] Found computed-state match: ${match.name}`);
      return match;
    }
  }
  
  if (normalizedRequest.includes('size')) {
    match = availableTypes.find(t =>
      t.name.toLowerCase().includes('size') ||
      t.displayName.toLowerCase().includes('size')
    );
    if (match) {
      console.log(`[Matching] Found size match: ${match.name}`);
      return match;
    }
  }
  
  // Try partial matching
  match = availableTypes.find(t => 
    t.name.toLowerCase().includes(normalizedRequest) ||
    normalizedRequest.includes(t.name.toLowerCase())
  );
  
  if (!match) {
    console.error(
      `[Matching] No matching data element type found for "${requestedType}". Available types:`,
      availableTypes.map(t => ({ name: t.name, displayName: t.displayName }))
    );
  } else {
    console.log(`[Matching] Found partial match: ${match.name}`);
  }
  
  return match || null;
};

// Step 4: Caching mechanism
export const getOrDiscoverDataElementTypes = async (extensionId: string): Promise<DataElementType[]> => {
  // Check cache first
  if (extensionTypeCache.has(extensionId)) {
    console.log(`[Cache] Using cached data element types for extension: ${extensionId}`);
    return extensionTypeCache.get(extensionId)!;
  }
  
  // Discover and cache
  console.log(`[Cache] Discovering data element types for extension: ${extensionId}`);
  const types = await discoverDataElementTypes(extensionId);
  extensionTypeCache.set(extensionId, types);
  console.log(`[Cache] Cached ${types.length} types for extension ${extensionId}`);
  
  return types;
};

// Function to clear cache if needed (e.g., after extension update)
export const clearExtensionTypeCache = (extensionId: string | null = null): void => {
  if (extensionId) {
    extensionTypeCache.delete(extensionId);
    console.log(`[Cache] Cleared cache for extension: ${extensionId}`);
  } else {
    extensionTypeCache.clear();
    console.log('[Cache] Cleared all extension type caches');
  }
};

// Legacy function for backward compatibility - now uses dynamic discovery
export const getDataElementDelegateDescriptorIds = async (extensionId: string): Promise<{ computedState: string | null; size: string | null }> => {
  try {
    const types = await getOrDiscoverDataElementTypes(extensionId);
    
    const computedStateType = findMatchingDataElementType(types, 'computed-state');
    const sizeType = findMatchingDataElementType(types, 'size');
    
    return {
      computedState: computedStateType?.delegateDescriptorId || null,
      size: sizeType?.delegateDescriptorId || null
    };
  } catch (error) {
    console.error('Error getting delegate descriptor IDs:', error);
    return {
      computedState: null,
      size: null
    };
  }
};

// ============================================================================
// STEP 6: Diagnostic Function
// ============================================================================

export interface DiagnosticResult {
  success: boolean;
  extensionId?: string;
  types?: DataElementType[];
  error?: string;
}

// Runs comprehensive diagnostics on ACDL extension
export const diagnoseACDLExtension = async (
  propertyId: string,
  extensionId: string | null = null
): Promise<DiagnosticResult> => {
  console.log('\n=== ACDL Extension Diagnostic ===\n');
  
  try {
    let acdlExtensionId = extensionId;
    
    // Auto-discover ACDL extension if not provided
    if (!acdlExtensionId) {
      console.log('[Diagnostic] Auto-discovering ACDL extension...');
      acdlExtensionId = await getACDLExtensionId(propertyId);
      console.log(`[Diagnostic] ✓ Found ACDL Extension: ${acdlExtensionId}\n`);
      
      // Get extension details for logging
      const extResponse = await reactorApi.get(`/extensions/${acdlExtensionId}`);
      const acdlExt = extResponse.data.data;
      
      console.log('[Diagnostic] Extension Details:');
      console.log('  ID:', acdlExt.id);
      console.log('  Name:', acdlExt.attributes.name);
      console.log('  Display Name:', acdlExt.attributes.display_name);
      console.log('  Version:', acdlExt.attributes.version);
      console.log();
    }
    
    // Discover data element types
    console.log('[Diagnostic] Discovering data element types...');
    const types = await discoverDataElementTypes(acdlExtensionId);
    
    console.log('=== Available Data Element Types ===\n');
    
    if (types.length === 0) {
      console.warn('[Diagnostic] ⚠ No data element types found!');
      return { success: false, types: [], error: 'No data element types found' };
    }
    
    types.forEach((type, index) => {
      console.log(`${index + 1}. ${type.displayName}`);
      console.log(`   Name: ${type.name}`);
      console.log(`   Delegate Descriptor ID: ${type.delegateDescriptorId}`);
      if (type.schema) {
        console.log(`   Schema: Available`);
      }
      console.log();
    });
    
    console.log('=== Usage Examples ===\n');
    
    const computedType = types.find(t => 
      t.name.toLowerCase().includes('computed') || 
      t.name.toLowerCase().includes('state')
    );
    
    if (computedType) {
      console.log('For Computed State data elements, use:');
      console.log(`  type: "computed-state"`);
      console.log(`  This will resolve to: ${computedType.delegateDescriptorId}`);
      console.log();
    }
    
    const sizeType = types.find(t => t.name.toLowerCase().includes('size'));
    
    if (sizeType) {
      console.log('For Data Layer Size data elements, use:');
      console.log(`  type: "size"`);
      console.log(`  This will resolve to: ${sizeType.delegateDescriptorId}`);
      console.log();
    }
    
    console.log('=== Diagnostic Complete ===\n');
    
    return {
      success: true,
      extensionId: acdlExtensionId,
      types: types
    };
    
  } catch (error: any) {
    console.error('[Diagnostic] ✗ Diagnostic failed:', error.message);
    return { success: false, error: error.message };
  }
};

// ============================================================================
// STEP 8: Initialization Function
// ============================================================================

export interface InitializationResult {
  success: boolean;
  extensionId?: string;
  availableTypes?: DataElementType[];
  error?: string;
}

// Initializes the data element creation system
export const initializeDataElementCreation = async (propertyId: string): Promise<InitializationResult> => {
  console.log('[Init] Initializing data element creation system...\n');
  
  try {
    // Run diagnostics
    const diagnosticResults = await diagnoseACDLExtension(propertyId);
    
    if (!diagnosticResults.success) {
      throw new Error('Failed to initialize: ' + diagnosticResults.error);
    }
    
    console.log('[Init] ✓ System initialized successfully');
    console.log(`[Init]   Extension ID: ${diagnosticResults.extensionId}`);
    console.log(`[Init]   Available Types: ${diagnosticResults.types?.length || 0}\n`);
    
    return {
      success: true,
      extensionId: diagnosticResults.extensionId,
      availableTypes: diagnosticResults.types
    };
    
  } catch (error: any) {
    console.error('[Init] ✗ Initialization failed:', error.message);
    throw error;
  }
};

// Validate data element configuration
export const validateDataElementConfig = (config: DataElementConfig): { valid: boolean; errors: string[] } => {
  const errors: string[] = [];
  
  if (!config.name || typeof config.name !== 'string' || config.name.trim().length === 0) {
    errors.push('Name is required and must be a non-empty string');
  }
  
  if (!config.type || !['computed-state', 'size'].includes(config.type)) {
    errors.push('Type is required and must be either "computed-state" or "size"');
  }
  
  if (config.type === 'computed-state' && config.path === undefined) {
    // Path is optional but recommended for computed-state (empty string returns full state)
    console.warn('Computed state data element without path will return entire data layer state');
  }
  
  if (config.type === 'size' && config.path) {
    console.warn('Path is ignored for Data Layer Size type');
  }
  
  if (config.defaultValue !== undefined && typeof config.defaultValue !== 'string') {
    errors.push('Default value must be a string');
  }
  
  if (config.enabled !== undefined && typeof config.enabled !== 'boolean') {
    errors.push('Enabled must be a boolean');
  }
  
  if (config.cleanText !== undefined && typeof config.cleanText !== 'boolean') {
    errors.push('Clean text must be a boolean');
  }
  
  if (config.forceLowerCase !== undefined && typeof config.forceLowerCase !== 'boolean') {
    errors.push('Force lowercase must be a boolean');
  }
  
  return {
    valid: errors.length === 0,
    errors
  };
};

// ============================================================================
// REVISION FUNCTIONS - Required before adding to library
// ============================================================================

/**
 * Revises a resource using PATCH method
 * This is the correct way to revise resources in Adobe Launch API
 * After revision, dirty becomes false and revision_number increments
 * 
 * @param resourceType - Type of resource: 'data_elements', 'rules', or 'extensions'
 * @param resourceId - ID of the resource to revise
 * @returns The revised resource object
 */
/**
 * Revises an extension and polls until the extension package is processed.
 * This is required for extensions because they need package processing to complete before being added to libraries.
 * 
 * Based on external validation: Extensions require polling extension_package status until 'succeeded'
 * 
 * @param extensionId Extension ID to revise
 * @param pollIntervalMs Polling interval in milliseconds (default: 2000)
 * @param pollTimeoutMs Maximum time to wait for package processing (default: 120000 = 2 minutes)
 * @returns Revised extension object
 */
export const reviseExtensionWithPolling = async (
  extensionId: string,
  pollIntervalMs: number = 2000,
  pollTimeoutMs: number = 120000
): Promise<any> => {
  try {
    const endpoint = `/extensions/${extensionId}`;
    console.log(`\n╔════════════════════════════════════════════════════════════════════╗`);
    console.log(`║  EXTENSION REVISION WITH PACKAGE POLLING                          ║`);
    console.log(`╚════════════════════════════════════════════════════════════════════╝`);
    console.log(`[Extension Revision] Extension ID: ${extensionId}`);
    console.log(`[Extension Revision] Starting revision process...`);
    console.log(`[Extension Revision] PATCH endpoint: ${endpoint}`);
    
    // Step 1: PATCH to revise the extension
    const payload = {
      data: {
        attributes: {},
        meta: {
          action: 'revise'
        },
        id: extensionId,
        type: 'extensions'
      }
    };
    
    console.log(`\n[Extension Revision] ──────────────────────────────────────────────────`);
    console.log(`[Extension Revision] STEP 1: PATCH REQUEST TO REVISE EXTENSION`);
    console.log(`[Extension Revision] ──────────────────────────────────────────────────`);
    console.log(`[Extension Revision] Payload:`, JSON.stringify(payload, null, 2));
    
    const patchResponse = await reactorApi.patch(endpoint, payload);
    const revisedExtension = patchResponse.data.data;
    
    const revisionNumber = revisedExtension.attributes?.revision_number || 'unknown';
    const dirty = revisedExtension.attributes?.dirty !== undefined ? revisedExtension.attributes.dirty : 'unknown';
    
    console.log(`[Extension Revision] ✓ PATCH request succeeded`);
    console.log(`[Extension Revision]   Response status: ${patchResponse.status}`);
    console.log(`[Extension Revision]   Revision number: ${revisionNumber}`);
    console.log(`[Extension Revision]   Dirty: ${dirty}`);
    
    // Step 2: Poll extension_package until status is 'succeeded'
    console.log(`\n[Extension Revision] ──────────────────────────────────────────────────`);
    console.log(`[Extension Revision] STEP 2: POLLING EXTENSION PACKAGE STATUS`);
    console.log(`[Extension Revision] ──────────────────────────────────────────────────`);
    console.log(`[Extension Revision] Starting to poll extension_package status...`);
    
    const startTime = Date.now();
    let currentExtension = revisedExtension;
    let packageId: string | undefined = currentExtension?.relationships?.extension_package?.data?.id;
    
    // First, wait a moment for package to be created/updated
    await new Promise(resolve => setTimeout(resolve, 1000));
    
    // Get fresh extension data to ensure we have the latest package ID
    const getExtension = async () => {
      const response = await reactorApi.get(`/extensions/${extensionId}`);
      return response.data.data;
    };
    
    currentExtension = await getExtension();
    packageId = currentExtension?.relationships?.extension_package?.data?.id;
    
    if (!packageId) {
      console.warn(`[Extension Revision] ⚠ Package ID not found immediately, will poll for it...`);
    } else {
      console.log(`[Extension Revision] Found package ID: ${packageId}`);
    }
    
    // Poll until package status is 'succeeded'
    while (true) {
      // Check timeout
      if (Date.now() - startTime > pollTimeoutMs) {
        throw new Error(
          `Timed out waiting for extension package to be processed for ${extensionId}. ` +
          `Timeout: ${pollTimeoutMs}ms. Last known extension state: ` +
          JSON.stringify({
            dirty: currentExtension?.attributes?.dirty,
            revision_number: currentExtension?.attributes?.revision_number,
            package_id: packageId
          })
        );
      }
      
      // Refresh extension to get latest package ID
      currentExtension = await getExtension();
      packageId = currentExtension?.relationships?.extension_package?.data?.id;
      
      if (!packageId) {
        // Package not created yet, wait and retry
        console.log(`[Extension Revision] Package ID not yet available, waiting ${pollIntervalMs}ms...`);
        await new Promise(resolve => setTimeout(resolve, pollIntervalMs));
        continue;
      }
      
      // Fetch package resource to check status
      try {
        const packageResponse = await reactorApi.get(`/extension_packages/${packageId}`);
        const pkg = packageResponse.data?.data;
        const status = pkg?.attributes?.status;
        
        console.log(`[Extension Revision] Package ${packageId} status: ${status}`);
        
        if (status === 'succeeded') {
          console.log(`\n[Extension Revision] ──────────────────────────────────────────────────`);
          console.log(`[Extension Revision] ✓ PACKAGE PROCESSING SUCCEEDED!`);
          console.log(`[Extension Revision] ──────────────────────────────────────────────────`);
          console.log(`[Extension Revision] Extension ID: ${extensionId}`);
          console.log(`[Extension Revision] Package ID: ${packageId}`);
          console.log(`[Extension Revision] Package Status: succeeded`);
          
          // Wait a moment for extension state to fully propagate after package processing
          console.log(`[Extension Revision] Waiting 2 seconds for extension state to propagate...`);
          await new Promise(resolve => setTimeout(resolve, 2000));
          
          // Get final extension state after package processing
          console.log(`\n[Extension Revision] ──────────────────────────────────────────────────`);
          console.log(`[Extension Revision] STEP 3: VERIFYING FINAL EXTENSION STATE`);
          console.log(`[Extension Revision] ──────────────────────────────────────────────────`);
          currentExtension = await getExtension();
          const finalDirty = currentExtension?.attributes?.dirty;
          const finalRevisionNumber = currentExtension?.attributes?.revision_number;
          const finalStatus = currentExtension?.attributes?.status;
          
          console.log(`[Extension Revision] Final extension state after package processing:`);
          console.log(`[Extension Revision]   dirty: ${finalDirty}`);
          console.log(`[Extension Revision]   revision_number: ${finalRevisionNumber}`);
          console.log(`[Extension Revision]   status: ${finalStatus}`);
          console.log(`[Extension Revision]   relationships:`, JSON.stringify({
            extension_package: currentExtension?.relationships?.extension_package?.data?.id,
            revision: currentExtension?.relationships?.revision?.data?.id
          }, null, 2));
          
          // Verify extension is actually revised (dirty should be false)
          if (finalDirty === true) {
            console.warn(`[Extension Revision] ⚠ WARNING: Extension is still dirty after package processing!`);
            console.warn(`[Extension Revision]   This may cause issues when adding to library.`);
            console.warn(`[Extension Revision]   Waiting additional 2 seconds for revision to propagate...`);
            await new Promise(resolve => setTimeout(resolve, 2000));
            
            // Re-check one more time
            currentExtension = await getExtension();
            const recheckDirty = currentExtension?.attributes?.dirty;
            console.log(`[Extension Revision]   After additional wait - dirty: ${recheckDirty}`);
            
            if (recheckDirty === true) {
              console.error(`[Extension Revision] ✗ Extension still dirty after package processing and additional wait`);
              throw new Error(
                `Extension ${extensionId} package processing succeeded but extension is still dirty. ` +
                `Extension may need manual revision or there may be an issue with the extension configuration.`
              );
            }
          }
          
          // Final verification: Check if extension has a revision relationship
          // Some extensions might need this to be properly "revised"
          const hasRevisionRelationship = currentExtension?.relationships?.revision?.data?.id;
          
          if (hasRevisionRelationship) {
            console.log(`[Extension Revision]   Revision relationship found: ${hasRevisionRelationship}`);
          } else {
            console.log(`[Extension Revision]   No revision relationship found (may be normal for some extensions)`);
          }
          
          // Primary verification: dirty MUST be false (this is what the API checks)
          // Note: revision_number may reset to 0 for catalog extensions after package processing,
          // but dirty: false is the key indicator that revision is complete
          if (finalDirty === false) {
            console.log(`\n[Extension Revision] ──────────────────────────────────────────────────`);
            console.log(`[Extension Revision] ✓ REVISION COMPLETE - EXTENSION READY FOR LIBRARY`);
            console.log(`[Extension Revision] ──────────────────────────────────────────────────`);
            console.log(`[Extension Revision] Verification Summary:`);
            console.log(`[Extension Revision]   ✓ dirty: ${finalDirty} (PRIMARY CHECK - must be false)`);
            console.log(`[Extension Revision]   ✓ package_status: succeeded (package processing complete)`);
            console.log(`[Extension Revision]   ℹ revision_number: ${finalRevisionNumber} (may be 0 for catalog extensions)`);
            console.log(`[Extension Revision]   ℹ Note: revision_number resetting to 0 is normal for catalog extensions`);
            console.log(`[Extension Revision]   ℹ What matters: dirty=false AND package_status=succeeded`);
            console.log(`[Extension Revision] Extension ${extensionId} is ready to be added to library`);
            console.log(`╚════════════════════════════════════════════════════════════════════╝\n`);
            return currentExtension;
          } else {
            // Extension is still dirty - this is a problem
            console.error(`\n[Extension Revision] ──────────────────────────────────────────────────`);
            console.error(`[Extension Revision] ✗ EXTENSION STILL DIRTY AFTER REVISION`);
            console.error(`[Extension Revision] ──────────────────────────────────────────────────`);
            console.error(`[Extension Revision] dirty: ${finalDirty} (MUST be false)`);
            console.error(`[Extension Revision] revision_number: ${finalRevisionNumber}`);
            console.error(`[Extension Revision] This extension cannot be added to library - it needs revision`);
            console.error(`[Extension Revision] Waiting 3 more seconds and re-checking...`);
            await new Promise(resolve => setTimeout(resolve, 3000));
            
            // Final check
            currentExtension = await getExtension();
            const finalCheckDirty = currentExtension?.attributes?.dirty;
            const finalCheckRevisionNumber = currentExtension?.attributes?.revision_number;
            
            console.log(`[Extension Revision]   Final check - dirty: ${finalCheckDirty}, revision_number: ${finalCheckRevisionNumber}`);
            
            if (finalCheckDirty === false) {
              console.log(`[Extension Revision] ✓ Extension state stabilized (dirty=false), ready for library`);
              return currentExtension;
            } else {
              console.error(`[Extension Revision] ✗ Extension still dirty after waiting - will fail library addition`);
              throw new Error(
                `Extension ${extensionId} could not be revised. ` +
                `dirty=${finalCheckDirty} (must be false). ` +
                `Package processing succeeded but extension remains dirty.`
              );
            }
          }
        }
        
        if (status === 'failed') {
          const errors = pkg?.attributes?.errors || [];
          throw new Error(
            `Extension package processing failed for package ${packageId}. ` +
            `Errors: ${JSON.stringify(errors)}`
          );
        }
        
        // Status is 'pending' or 'processing' - wait and retry
        console.log(`[Extension Revision] Package status is '${status}', waiting ${pollIntervalMs}ms before retry...`);
        await new Promise(resolve => setTimeout(resolve, pollIntervalMs));
        
      } catch (packageError: any) {
        if (packageError.response?.status === 404) {
          // Package resource not found yet, wait and retry
          console.log(`[Extension Revision] Package resource not found yet, waiting ${pollIntervalMs}ms...`);
          await new Promise(resolve => setTimeout(resolve, pollIntervalMs));
          continue;
        }
        throw packageError;
      }
    }
    
  } catch (error: any) {
    console.error(`[Extension Revision] ✗ Failed to revise extension ${extensionId}:`, error.message);
    console.error(`[Extension Revision]   Endpoint attempted: /extensions/${extensionId}`);
    if (error.response) {
      console.error(`[Extension Revision]   Response status: ${error.response.status}`);
      console.error(`[Extension Revision]   Response data:`, JSON.stringify(error.response.data, null, 2));
    } else {
      console.error(`[Extension Revision]   Error details:`, error);
    }
    throw error;
  }
};

/**
 * Revises a resource (data element, rule, or extension).
 * For extensions, uses the polling-based revision function.
 * For data elements and rules, uses simple PATCH.
 * 
 * @param resourceType Type of resource to revise
 * @param resourceId Resource ID to revise
 * @returns Revised resource object
 */
export const reviseResource = async (resourceType: 'data_elements' | 'rules' | 'extensions', resourceId: string): Promise<any> => {
  // Extensions require special handling with package polling
  if (resourceType === 'extensions') {
    return await reviseExtensionWithPolling(resourceId);
  }
  
  // Data elements and rules use simple PATCH
  try {
    const endpoint = `/${resourceType}/${resourceId}`;
    console.log(`[Revision] Revising ${resourceType} ${resourceId}...`);
    console.log(`[Revision] PATCH endpoint: ${endpoint}`);
    
    const payload = {
      data: {
        attributes: {},
        meta: {
          action: 'revise'
        },
        id: resourceId,
        type: resourceType
      }
    };
    
    console.log(`[Revision] Payload:`, JSON.stringify(payload, null, 2));
    
    const response = await reactorApi.patch(endpoint, payload);
    const revisedResource = response.data.data;
    
    const revisionNumber = revisedResource.attributes?.revision_number || 'unknown';
    const dirty = revisedResource.attributes?.dirty !== undefined ? revisedResource.attributes.dirty : 'unknown';
    
    console.log(`[Revision] ✓ Revised ${resourceType} ${resourceId}`);
    console.log(`[Revision]   Revision number: ${revisionNumber}, Dirty: ${dirty}`);
    console.log(`[Revision]   Response status: ${response.status}`);
    
    return revisedResource;
  } catch (error: any) {
    console.error(`[Revision] ✗ Failed to revise ${resourceType} ${resourceId}:`, error.message);
    console.error(`[Revision]   Endpoint attempted: /${resourceType}/${resourceId}`);
    if (error.response) {
      console.error(`[Revision]   Response status: ${error.response.status}`);
      console.error(`[Revision]   Response data:`, JSON.stringify(error.response.data, null, 2));
      console.error(`[Revision]   Response headers:`, error.response.headers);
    } else {
      console.error(`[Revision]   Error details:`, error);
    }
    throw error;
  }
};

/**
 * Gets the latest revision for a data element (DEPRECATED - use reviseResource instead)
 * @deprecated Use reviseResource('data_elements', id) instead
 */
export const getDataElementRevision = async (dataElementId: string): Promise<string | null> => {
  try {
    console.log(`[Revision] Getting revision for data element: ${dataElementId}`);
    
    // Option 1: Check if data element has a revision relationship
    const deResponse = await reactorApi.get(`/data_elements/${dataElementId}`);
    const dataElement = deResponse.data.data;
    
    // Check revision relationship
    const revisionId = dataElement.relationships?.revision?.data?.id;
    if (revisionId) {
      console.log(`[Revision] ✓ Found existing revision: ${revisionId}`);
      return revisionId;
    }
    
    // Option 2: Try to fetch revisions list
    try {
      const revisionsResponse = await reactorApi.get(`/data_elements/${dataElementId}/revisions`, {
        params: {
          'page[size]': 1,
          'sort': '-created_at' // Get latest first
        }
      });
      
      const revisions = revisionsResponse.data.data || [];
      if (revisions.length > 0) {
        const latestRevision = revisions[0];
        console.log(`[Revision] ✓ Found latest revision from list: ${latestRevision.id}`);
        return latestRevision.id;
      }
    } catch (revisionsError: any) {
      console.log(`[Revision] Could not fetch revisions list (endpoint may not exist): ${revisionsError.message}`);
    }
    
    // Option 3: Try PATCH to trigger revision (if needed)
    // Note: This might not work, but worth trying
    try {
      const patchPayload = {
        data: {
          id: dataElementId,
          type: 'data_elements',
          meta: {
            action: 'revise'
          }
        }
      };
      
      const patchResponse = await reactorApi.patch(`/data_elements/${dataElementId}`, patchPayload);
      const patchedDataElement = patchResponse.data.data;
      
      const newRevisionId = patchedDataElement.relationships?.revision?.data?.id;
      if (newRevisionId) {
        console.log(`[Revision] ✓ Created revision via PATCH: ${newRevisionId}`);
        return newRevisionId;
      }
    } catch (patchError: any) {
      console.log(`[Revision] PATCH method not supported: ${patchError.message}`);
      if (patchError.response) {
        console.log(`[Revision] PATCH response status: ${patchError.response.status}`);
        console.log(`[Revision] PATCH response data:`, JSON.stringify(patchError.response.data, null, 2));
      }
    }
    
    // If no revision found, log full data element details for debugging
    console.warn(`[Revision] ⚠ No revision found for data element ${dataElementId}`);
    console.log(`[Revision] Data element relationships:`, JSON.stringify(dataElement.relationships, null, 2));
    console.log(`[Revision] Data element attributes:`, JSON.stringify(dataElement.attributes, null, 2));
    
    return null;
  } catch (error: any) {
    console.error(`[Revision] ✗ Failed to get revision for data element ${dataElementId}:`, error.message);
    if (error.response) {
      console.error(`[Revision] Response status: ${error.response.status}`);
      console.error(`[Revision] Response data:`, JSON.stringify(error.response.data, null, 2));
      console.error(`[Revision] Response headers:`, error.response.headers);
    }
    return null;
  }
};

/**
 * Gets the latest revision for a rule
 * Rules must have a revision before they can be added to a library
 * In Reactor API, revisions are created automatically when resources are saved
 */
export const getRuleRevision = async (ruleId: string): Promise<string | null> => {
  try {
    console.log(`[Revision] Getting revision for rule: ${ruleId}`);
    
    // Option 1: Check if rule has a revision relationship
    const ruleResponse = await reactorApi.get(`/rules/${ruleId}`);
    const rule = ruleResponse.data.data;
    
    // Check revision relationship
    const revisionId = rule.relationships?.revision?.data?.id;
    if (revisionId) {
      console.log(`[Revision] ✓ Found existing revision: ${revisionId}`);
      return revisionId;
    }
    
    // Option 2: Try to fetch revisions list
    try {
      const revisionsResponse = await reactorApi.get(`/rules/${ruleId}/revisions`, {
        params: {
          'page[size]': 1,
          'sort': '-created_at' // Get latest first
        }
      });
      
      const revisions = revisionsResponse.data.data || [];
      if (revisions.length > 0) {
        const latestRevision = revisions[0];
        console.log(`[Revision] ✓ Found latest revision from list: ${latestRevision.id}`);
        return latestRevision.id;
      }
    } catch (revisionsError: any) {
      console.log(`[Revision] Could not fetch revisions list (endpoint may not exist): ${revisionsError.message}`);
    }
    
    // Option 3: Try PATCH to trigger revision (if needed)
    // Note: This might not work, but worth trying
    try {
      const patchPayload = {
        data: {
          id: ruleId,
          type: 'rules',
          meta: {
            action: 'revise'
          }
        }
      };
      
      const patchResponse = await reactorApi.patch(`/rules/${ruleId}`, patchPayload);
      const patchedRule = patchResponse.data.data;
      
      const newRevisionId = patchedRule.relationships?.revision?.data?.id;
      if (newRevisionId) {
        console.log(`[Revision] ✓ Created revision via PATCH: ${newRevisionId}`);
        return newRevisionId;
      }
    } catch (patchError: any) {
      console.log(`[Revision] PATCH method not supported: ${patchError.message}`);
      if (patchError.response) {
        console.log(`[Revision] PATCH response status: ${patchError.response.status}`);
        console.log(`[Revision] PATCH response data:`, JSON.stringify(patchError.response.data, null, 2));
      }
    }
    
    // If no revision found, log full rule details for debugging
    console.warn(`[Revision] ⚠ No revision found for rule ${ruleId}`);
    console.log(`[Revision] Rule relationships:`, JSON.stringify(rule.relationships, null, 2));
    console.log(`[Revision] Rule attributes:`, JSON.stringify(rule.attributes, null, 2));
    
    return null;
  } catch (error: any) {
    console.error(`[Revision] ✗ Failed to get revision for rule ${ruleId}:`, error.message);
    if (error.response) {
      console.error(`[Revision] Response status: ${error.response.status}`);
      console.error(`[Revision] Response data:`, JSON.stringify(error.response.data, null, 2));
      console.error(`[Revision] Response headers:`, error.response.headers);
    }
    return null;
  }
};

// ============================================================================
// STEP 5: Refactored createDataElement with Dynamic Discovery
// ============================================================================

// Create a single data element with dynamically discovered delegate descriptor ID
export const createDataElement = async (
  propertyId: string,
  extensionId: string,
  config: DataElementConfig
): Promise<any> => {
  try {
    console.log(`[Create] Creating data element: ${config.name} (type: ${config.type})`);
    
    // Step 1: Validate configuration
    const validation = validateDataElementConfig(config);
    if (!validation.valid) {
      throw new Error(`Validation failed: ${validation.errors.join(', ')}`);
    }
    
    // Step 2: Discover available data element types (uses cache if available)
    console.log(`[Create] Discovering available data element types...`);
    const availableTypes = await getOrDiscoverDataElementTypes(extensionId);
    
    if (availableTypes.length === 0) {
      throw new Error(
        'No data element types found for this extension. ' +
        'The extension may not support data elements or there was an error discovering types.'
      );
    }
    
    // Step 3: Find matching type
    const matchingType = findMatchingDataElementType(availableTypes, config.type);
    
    if (!matchingType) {
      throw new Error(
        `No matching data element type found for "${config.type}". ` +
        `Available types: ${availableTypes.map(t => t.name).join(', ')}`
      );
    }
    
    console.log(`[Create] Using data element type: "${matchingType.displayName}" (${matchingType.delegateDescriptorId})`);
    
    // Step 4: Build settings based on type
    let settings: any = {};
    
    if (config.type === 'computed-state' || matchingType.name.toLowerCase().includes('computed')) {
      settings = {
        path: config.path || ''
      };
      console.log(`[Create] Data layer path: "${settings.path}"`);
    }
    // For 'size' type, settings remain empty object
    
    // Step 5: Build payload
    const payload = {
      data: {
        attributes: {
          name: config.name,
          delegate_descriptor_id: matchingType.delegateDescriptorId,
          settings: JSON.stringify(settings),
          enabled: config.enabled !== undefined ? config.enabled : true,
          clean_text: config.cleanText !== undefined ? config.cleanText : false,
          force_lower_case: config.forceLowerCase !== undefined ? config.forceLowerCase : false,
          storage_duration: config.storageDuration !== undefined ? config.storageDuration : null,
          default_value: config.defaultValue || ''
        },
        relationships: {
          extension: {
            data: {
              id: extensionId,
              type: 'extensions'
            }
          }
        },
        type: 'data_elements'
      }
    };
    
    console.log('[Create] Payload:', JSON.stringify(payload, null, 2));
    
    // Step 6: Create data element via API
    const response = await reactorApi.post(`/properties/${propertyId}/data_elements`, payload);
    const dataElement = response.data.data;
    
    console.log(`[Create] ✓ Successfully created data element: ${config.name} (${dataElement.id})`);
    
    // Step 7: Revise data element immediately (required before adding to library)
    console.log(`[Create] Revising data element...`);
    let revisedDataElement;
    try {
      revisedDataElement = await reviseResource('data_elements', dataElement.id);
      console.log(`[Create] ✓ Data element revised successfully`);
    } catch (reviseError: any) {
      console.warn(`[Create] ⚠ Failed to revise data element: ${reviseError.message}`);
      console.warn(`[Create]   The data element may need manual revision before adding to library`);
      // Continue with original data element - revision can happen later
      revisedDataElement = dataElement;
    }
    
    // Return the revised data element (or original if revision failed)
    // Use the same ID - it doesn't change after revision
    return revisedDataElement || dataElement;
    
  } catch (error: any) {
    console.error(`[Create] ✗ Failed to create data element: ${config.name}`, {
      error: error.message,
      response: error.response?.data
    });
    
    // Handle specific error cases
    if (error.response?.status === 409) {
      const detail = error.response?.data?.errors?.[0]?.detail || 'Data element already exists';
      throw new Error(`Conflict: ${detail}`);
    } else if (error.response?.status === 400) {
      const detail = error.response?.data?.errors?.[0]?.detail || 'Invalid request parameters';
      throw new Error(`Bad Request: ${detail}`);
    } else if (error.response?.status === 422) {
      const errorCode = error.response?.data?.errors?.[0]?.code || '';
      const detail = error.response?.data?.errors?.[0]?.detail || 'Validation failed';
      
      // Check for invalid delegate descriptor ID
      if (errorCode === 'invalid-delegate_descriptor_id') {
        throw new Error(
          `Invalid delegate descriptor ID: ${detail}. ` +
          `The extension may not support this data element type. ` +
          `Please run diagnostics to see available types.`
        );
      }
      
      throw new Error(`Validation Error: ${detail}`);
    }
    
    throw error;
  }
};

// ============================================================================
// STEP 7: Updated Batch Creation Function with Dynamic Discovery
// ============================================================================

// Batch create data elements with dynamic type discovery
export const createDataElements = async (
  propertyId: string,
  dataElementConfigs: DataElementConfig[]
): Promise<DataElementCreationResult> => {
  console.log(`\n=== Creating ${dataElementConfigs.length} Data Elements ===\n`);
  
  const result: DataElementCreationResult = {
    created: [],
    failed: [],
    total: dataElementConfigs.length
  };
  
  try {
    // Step 1: Get ACDL extension ID
    console.log(`[Batch] Getting ACDL extension ID for property: ${propertyId}`);
    const extensionId = await getACDLExtensionId(propertyId);
    console.log(`[Batch] Using ACDL Extension: ${extensionId}\n`);
    
    // Step 2: Pre-discover types (this will be cached for subsequent calls)
    console.log('[Batch] Pre-discovering data element types...');
    const availableTypes = await getOrDiscoverDataElementTypes(extensionId);
    console.log(`[Batch] Found ${availableTypes.length} available types\n`);
    
    // Step 3: Pre-filter configs based on available types
    const configsToCreate: DataElementConfig[] = [];
    for (const config of dataElementConfigs) {
      const matchingType = findMatchingDataElementType(availableTypes, config.type);
      if (!matchingType) {
        console.warn(`[Batch] Skipping "${config.name}" - type "${config.type}" not available`);
        result.failed.push({
          name: config.name,
          error: `Type "${config.type}" is not supported by this extension package`
        });
      } else {
        configsToCreate.push(config);
      }
    }
    
    console.log(`[Batch] Will create ${configsToCreate.length} of ${dataElementConfigs.length} data elements\n`);
    
    // Step 4: Create each data element
    for (let i = 0; i < configsToCreate.length; i++) {
      const config = configsToCreate[i];
      
      try {
        console.log(`[Batch] [${i + 1}/${configsToCreate.length}] Creating: ${config.name}`);
        
        const created = await createDataElement(propertyId, extensionId, config);
        
        result.created.push({
          name: config.name,
          id: created.id
        });
        
        console.log(`[Batch] ✓ Success\n`);
        
      } catch (err: any) {
        const errorMessage = err?.message || 'Unknown error';
        result.failed.push({
          name: config.name,
          error: errorMessage
        });
        console.error(`[Batch] ✗ Failed: ${errorMessage}\n`);
        // Continue with next data element even if one fails
      }
    }
    
    console.log(`Batch creation complete: ${result.created.length} created, ${result.failed.length} failed`);
    return result;
  } catch (error: any) {
    // If we can't find the ACDL extension, all configs fail
    if (error.message?.includes('not installed')) {
      result.failed = dataElementConfigs.map(config => ({
        name: config.name,
        error: error.message
      }));
    } else {
      throw error;
    }
    return result;
  }
};

// Standard ACDL data elements set
export const STANDARD_ACDL_DATA_ELEMENTS: DataElementConfig[] = [
  // Page Information
  {
    name: 'ACDL - Page Name',
    type: 'computed-state',
    path: 'page.name',
    description: 'Page title/name from data layer'
  },
  {
    name: 'ACDL - Page URL',
    type: 'computed-state',
    path: 'page.url',
    description: 'Current page URL'
  },
  {
    name: 'ACDL - Page Type',
    type: 'computed-state',
    path: 'page.type',
    description: 'Page type/template'
  },
  {
    name: 'ACDL - Page Section',
    type: 'computed-state',
    path: 'page.section',
    description: 'Site section/category'
  },
  {
    name: 'ACDL - Page Language',
    type: 'computed-state',
    path: 'page.language',
    description: 'Page language code'
  },
  {
    name: 'ACDL - Page Referrer',
    type: 'computed-state',
    path: 'page.referrer',
    description: 'Previous page URL'
  },
  
  // User Information
  {
    name: 'ACDL - User ID',
    type: 'computed-state',
    path: 'user.id',
    description: 'Logged-in user identifier'
  },
  {
    name: 'ACDL - User Login Status',
    type: 'computed-state',
    path: 'user.loginStatus',
    description: 'User authentication status'
  },
  {
    name: 'ACDL - User Type',
    type: 'computed-state',
    path: 'user.type',
    description: 'User type or segment'
  },
  {
    name: 'ACDL - User Email',
    type: 'computed-state',
    path: 'user.email',
    description: 'User email address (hashed)'
  },
  
  // Product Information
  {
    name: 'ACDL - Product ID',
    type: 'computed-state',
    path: 'product.id',
    description: 'Product identifier/SKU'
  },
  {
    name: 'ACDL - Product Name',
    type: 'computed-state',
    path: 'product.name',
    description: 'Product name/title'
  },
  {
    name: 'ACDL - Product Price',
    type: 'computed-state',
    path: 'product.price',
    description: 'Product price'
  },
  {
    name: 'ACDL - Product Category',
    type: 'computed-state',
    path: 'product.category',
    description: 'Product category'
  },
  {
    name: 'ACDL - Product Brand',
    type: 'computed-state',
    path: 'product.brand',
    description: 'Product brand name'
  },
  
  // Event Information
  {
    name: 'ACDL - Event Name',
    type: 'computed-state',
    path: 'event.name',
    description: 'Current event name'
  },
  {
    name: 'ACDL - Event Type',
    type: 'computed-state',
    path: 'event.type',
    description: 'Event type/category'
  },
  
  // Component Information
  {
    name: 'ACDL - Component ID',
    type: 'computed-state',
    path: 'component.id',
    description: 'Component identifier'
  },
  {
    name: 'ACDL - Component Type',
    type: 'computed-state',
    path: 'component.type',
    description: 'Component type'
  },
  
  // Special Data Elements
  {
    name: 'ACDL - Complete State',
    type: 'computed-state',
    path: '',
    description: 'Returns entire data layer computed state'
  },
  {
    name: 'ACDL - Data Layer Size',
    type: 'size',
    description: 'Number of items in data layer array'
  }
];

// Default/essential data elements to install during property setup
// These are the most commonly used data elements for basic tracking
export const DEFAULT_ACDL_DATA_ELEMENTS: DataElementConfig[] = [
  // Essential Page Information
  {
    name: 'ACDL - Page Name',
    type: 'computed-state',
    path: 'page.name',
    description: 'Page title/name from data layer'
  },
  {
    name: 'ACDL - Page URL',
    type: 'computed-state',
    path: 'page.url',
    description: 'Current page URL'
  },
  {
    name: 'ACDL - Page Type',
    type: 'computed-state',
    path: 'page.type',
    description: 'Page type/template'
  },
  
  // Essential User Information
  {
    name: 'ACDL - User ID',
    type: 'computed-state',
    path: 'user.id',
    description: 'Logged-in user identifier'
  },
  {
    name: 'ACDL - User Login Status',
    type: 'computed-state',
    path: 'user.loginStatus',
    description: 'User authentication status'
  },
  
  // Essential Event Information
  {
    name: 'ACDL - Event Name',
    type: 'computed-state',
    path: 'event.name',
    description: 'Current event name'
  },
  
  // Useful for debugging
  {
    name: 'ACDL - Data Layer Size',
    type: 'size',
    description: 'Number of items in data layer array'
  }
];

// ============================================================================
// RULE CREATION FUNCTIONS
// ============================================================================

interface EventType {
  name: string;
  displayName: string;
  delegateDescriptorId: string;
  schema: any;
  requiredProperties?: string[];
  properties?: any;
}

interface ActionType {
  name: string;
  displayName: string;
  delegateDescriptorId: string;
  schema: any;
}

interface RuleConfig {
  enabled?: boolean;
}

interface EventConfig {
  eventType: string;
  method?: 'allData' | 'allEvents' | 'specificEvent';
  specificEvent?: string;
  scope?: 'all' | 'future' | 'past';
  order?: number;
  additionalSettings?: any;
}

interface ActionConfig {
  actionType: string;
  name: string;
  language?: 'javascript' | 'html';
  code: string;
  order?: number;
}

interface CompleteRule {
  rule: any;
  components: {
    events: any[];
    conditions: any[];
    actions: any[];
  };
}

// Cache for extension type discovery
const extensionEventCache = new Map<string, EventType[]>();
const extensionActionCache = new Map<string, ActionType[]>();

// ============================================================================
// STEP 1: Discover Event Types from ACDL Extension
// ============================================================================

export const discoverACDLEventTypes = async (extensionId: string): Promise<EventType[]> => {
  // Check cache first
  if (extensionEventCache.has(extensionId)) {
    console.log('[Rule Discovery] Using cached ACDL event types for extension:', extensionId);
    return extensionEventCache.get(extensionId)!;
  }
  
  try {
    console.log('[Rule Discovery] Discovering ACDL event types for extension:', extensionId);
    
    // Get extension details
    const extResponse = await reactorApi.get(`/extensions/${extensionId}`);
    const extension = extResponse.data.data;
    
    // Get the extension package ID
    const extensionPackageId = extension?.relationships?.updated_with_extension_package?.data?.id ||
                               extension?.relationships?.extension_package?.data?.id;
    
    if (!extensionPackageId) {
      throw new Error('Could not find extension package ID for extension');
    }
    
    // Get package details
    const packageDetails = await getExtensionPackageDetails(extensionPackageId);
    const packageName = packageDetails.attributes.name;
    
    console.log('[Rule Discovery] Package name:', packageName);
    console.log('[Rule Discovery] Package display name:', packageDetails.attributes.display_name);
    
    // Extract event types from package attributes
    const eventTypes = packageDetails.attributes.events || [];
    
    if (eventTypes.length === 0) {
      console.warn('[Rule Discovery] No event types found in extension package attributes.events');
      
      // Fallback: Try to construct from delegate_descriptor_ids
      const delegateDescriptorIds = packageDetails.attributes.delegate_descriptor_ids || [];
      const eventDelegates = delegateDescriptorIds.filter((id: string) => 
        id.includes('events')
      );
      
      if (eventDelegates.length > 0) {
        console.log('[Rule Discovery] Found event delegates in delegate_descriptor_ids, constructing types...');
        const constructedTypes: EventType[] = eventDelegates.map((delegateId: string) => {
          const parts = delegateId.split('::');
          const typeName = parts.length > 2 ? parts[2] : delegateId;
          return {
            name: typeName,
            displayName: typeName.replace(/-/g, ' ').replace(/\b\w/g, (l: string) => l.toUpperCase()),
            delegateDescriptorId: delegateId,
            schema: null
          };
        });
        console.log(`[Rule Discovery] Constructed ${constructedTypes.length} event types from delegate_descriptor_ids`);
        extensionEventCache.set(extensionId, constructedTypes);
        return constructedTypes;
      }
      
      extensionEventCache.set(extensionId, []);
      return [];
    }
    
    // Format the discovered event types with schema details
    const formattedEvents: EventType[] = eventTypes.map((evt: any) => {
      const delegateDescriptorId = `${packageName}::events::${evt.name}`;
      const eventType: EventType = {
        name: evt.name,
        displayName: evt.display_name || evt.name.replace(/-/g, ' ').replace(/\b\w/g, (l: string) => l.toUpperCase()),
        delegateDescriptorId: delegateDescriptorId,
        schema: evt.schema || null
      };
      
      // Extract schema details if available
      if (evt.schema && evt.schema.properties) {
        eventType.requiredProperties = evt.schema.required || [];
        eventType.properties = evt.schema.properties;
        
        console.log(`[Rule Discovery] Event: ${evt.name}`);
        console.log(`[Rule Discovery]   Required properties:`, eventType.requiredProperties);
        console.log(`[Rule Discovery]   All properties:`, Object.keys(evt.schema.properties));
      }
      
      return eventType;
    });
    
    console.log(`[Rule Discovery] Discovered ${formattedEvents.length} event types:`, formattedEvents.map(e => e.name));
    
    // Cache the results
    extensionEventCache.set(extensionId, formattedEvents);
    
    return formattedEvents;
  } catch (error: any) {
    console.error('[Rule Discovery] Error discovering event types:', error);
    throw error;
  }
};

// ============================================================================
// Event Type Matching Function
// ============================================================================

export const findMatchingEventType = (
  availableEvents: EventType[],
  requestedEventType: string
): EventType | null => {
  const normalized = requestedEventType.toLowerCase();
  
  console.log(`[Event Matching] Looking for type matching: "${requestedEventType}"`);
  console.log(`[Event Matching] Available types:`, availableEvents.map(e => e.name));
  
  // Strategy 1: Exact name match
  let match = availableEvents.find(evt => evt.name.toLowerCase() === normalized);
  if (match) {
    console.log(`[Event Matching] Found exact match: ${match.name}`);
    return match;
  }
  
  // Strategy 2: Contains matching keywords
  if (normalized.includes('data') || normalized.includes('push')) {
    match = availableEvents.find(evt => {
      const evtName = evt.name.toLowerCase();
      const evtDisplay = (evt.displayName || '').toLowerCase();
      
      return (evtName.includes('data') && evtName.includes('push')) ||
             (evtDisplay.includes('data') && evtDisplay.includes('push')) ||
             evtName.includes('datalayer');
    });
    
    if (match) {
      console.log(`[Event Matching] Found keyword match: ${match.name}`);
      return match;
    }
  }
  
  // Strategy 3: Partial match on name
  match = availableEvents.find(evt => 
    evt.name.toLowerCase().includes(normalized) ||
    normalized.includes(evt.name.toLowerCase())
  );
  
  if (match) {
    console.log(`[Event Matching] Found partial match: ${match.name}`);
    return match;
  }
  
  // Strategy 4: If only one event type available, use it
  if (availableEvents.length === 1) {
    console.log(`[Event Matching] Only one event type available, using: ${availableEvents[0].name}`);
    return availableEvents[0];
  }
  
  // No match found
  console.error(`[Event Matching] No matching event type found for: "${requestedEventType}"`);
  console.error('[Event Matching] Available event types:', availableEvents.map(e => ({ name: e.name, displayName: e.displayName })));
  
  return null;
};

// ============================================================================
// Event Configuration Validation Function
// ============================================================================

export const validateACDLEventConfig = (config: EventConfig): void => {
  /**
   * Validates ACDL event configuration before API call
   * @throws Error if configuration is invalid
   */
  
  const validMethods = ['allData', 'allEvents', 'specificEvent'];
  const validScopes = ['all', 'future', 'past'];
  
  // Validate method
  if (!config.method) {
    throw new Error('method is required in event configuration');
  }
  
  if (!validMethods.includes(config.method)) {
    throw new Error(
      `Invalid method: "${config.method}". ` +
      `Must be one of: ${validMethods.join(', ')}`
    );
  }
  
  // Validate specificEvent when method is 'specificEvent'
  if (config.method === 'specificEvent' && !config.specificEvent) {
    throw new Error(
      'specificEvent is required when method is "specificEvent"'
    );
  }
  
  // Validate scope
  if (!config.scope) {
    throw new Error('scope is required in event configuration');
  }
  
  if (!validScopes.includes(config.scope)) {
    throw new Error(
      `Invalid scope: "${config.scope}". ` +
      `Must be one of: ${validScopes.join(', ')}`
    );
  }
};

// ============================================================================
// Event Settings Builder Function
// ============================================================================

export const buildEventSettings = (
  eventType: EventType,
  userConfig: any
): any => {
  /**
   * Builds complete settings object based on event type schema
   * Ensures all required properties are included
   */
  
  const settings: any = {};
  
  // If no schema, use user config with defaults
  if (!eventType.schema || !eventType.properties) {
    console.log('[Settings Builder] No schema available, using user config with defaults');
    return {
      method: userConfig.method || 'specificEvent',
      specificEvent: userConfig.specificEvent || '',
      scope: userConfig.scope || 'all'
    };
  }
  
  const properties = eventType.properties;
  const required = eventType.requiredProperties || [];
  
  console.log('[Settings Builder] Building settings from schema...');
  console.log('[Settings Builder]   Schema properties:', Object.keys(properties));
  console.log('[Settings Builder]   Required properties:', required);
  
  // Process each property in the schema
  Object.keys(properties).forEach(propName => {
    const propSchema = properties[propName];
    const isRequired = required.includes(propName);
    
    // Check if user provided this property
    if (userConfig.hasOwnProperty(propName)) {
      settings[propName] = userConfig[propName];
      console.log(`[Settings Builder]   ✓ ${propName}: ${settings[propName]} (from user config)`);
      return;
    }
    
    // Provide default values based on schema
    if (propSchema.type === 'string') {
      if (propSchema.enum && propSchema.enum.length > 0) {
        // Use first enum value as default
        settings[propName] = propSchema.default !== undefined ? propSchema.default : propSchema.enum[0];
        console.log(`[Settings Builder]   ✓ ${propName}: ${settings[propName]} (enum default)`);
      } else {
        settings[propName] = propSchema.default !== undefined ? propSchema.default : '';
        console.log(`[Settings Builder]   ✓ ${propName}: ${settings[propName]} (string default)`);
      }
    } else if (propSchema.type === 'boolean') {
      settings[propName] = propSchema.default !== undefined ? propSchema.default : false;
      console.log(`[Settings Builder]   ✓ ${propName}: ${settings[propName]} (boolean default)`);
    } else if (propSchema.type === 'number' || propSchema.type === 'integer') {
      settings[propName] = propSchema.default !== undefined ? propSchema.default : 0;
      console.log(`[Settings Builder]   ✓ ${propName}: ${settings[propName]} (number default)`);
    } else if (propSchema.type === 'object') {
      settings[propName] = propSchema.default !== undefined ? propSchema.default : {};
      console.log(`[Settings Builder]   ✓ ${propName}: [object] (object default)`);
    } else if (propSchema.type === 'array') {
      settings[propName] = propSchema.default !== undefined ? propSchema.default : [];
      console.log(`[Settings Builder]   ✓ ${propName}: [array] (array default)`);
    }
    
    // Warn if required but no value
    if (isRequired && (settings[propName] === undefined || settings[propName] === null)) {
      console.warn(`[Settings Builder]   ⚠ Required property "${propName}" has no value!`);
    }
  });
  
  // Common ACDL event properties (fallbacks if not in schema)
  if (!settings.hasOwnProperty('method')) {
    settings.method = userConfig.method || 'specificEvent';
    console.log(`[Settings Builder]   ✓ method: ${settings.method} (fallback)`);
  }
  
  if (!settings.hasOwnProperty('specificEvent')) {
    settings.specificEvent = userConfig.specificEvent || '';
    console.log(`[Settings Builder]   ✓ specificEvent: ${settings.specificEvent} (fallback)`);
  }
  
  if (!settings.hasOwnProperty('scope')) {
    settings.scope = userConfig.scope || 'all';
    console.log(`[Settings Builder]   ✓ scope: ${settings.scope} (fallback)`);
  }
  
  console.log('[Settings Builder] Final settings:', settings);
  
  return settings;
};

// ============================================================================
// Event Diagnostic Function
// ============================================================================

export interface EventDiagnosticResult {
  success: boolean;
  extensionId?: string;
  packageName?: string;
  eventTypes?: EventType[];
  error?: string;
}

export const diagnoseACDLEvents = async (extensionId: string): Promise<EventDiagnosticResult> => {
  console.log('\n=== ACDL Event Types Diagnostic ===\n');
  
  try {
    console.log('[Event Diagnostic] Extension ID:', extensionId);
    
    // Get extension details
    const extResponse = await reactorApi.get(`/extensions/${extensionId}`);
    const extension = extResponse.data.data;
    
    const packageId = extension?.relationships?.updated_with_extension_package?.data?.id ||
                      extension?.relationships?.extension_package?.data?.id;
    
    if (!packageId) {
      throw new Error('Could not find extension package ID');
    }
    
    console.log('[Event Diagnostic] Package ID:', packageId);
    
    // Get package details
    const packageDetails = await getExtensionPackageDetails(packageId);
    const packageName = packageDetails.attributes.name;
    
    console.log('[Event Diagnostic] Package Name:', packageName);
    console.log('[Event Diagnostic] Package Display Name:', packageDetails.attributes.display_name);
    
    // Extract event types
    const eventTypes = packageDetails.attributes.events || [];
    
    console.log('\n=== Available Event Types ===\n');
    
    if (eventTypes.length === 0) {
      console.warn('[Event Diagnostic] ⚠ No event types found in extension package!');
      return { success: false, eventTypes: [], error: 'No event types found' };
    }
    
    const formattedEvents: EventType[] = eventTypes.map((evt: any) => {
      const delegateDescriptorId = `${packageName}::events::${evt.name}`;
      const eventType: EventType = {
        name: evt.name,
        displayName: evt.display_name || evt.name.replace(/-/g, ' ').replace(/\b\w/g, (l: string) => l.toUpperCase()),
        delegateDescriptorId: delegateDescriptorId,
        schema: evt.schema || null
      };
      
      // Extract schema details if available
      if (evt.schema && evt.schema.properties) {
        eventType.requiredProperties = evt.schema.required || [];
        eventType.properties = evt.schema.properties;
      }
      
      return eventType;
    });
    
    formattedEvents.forEach((eventType, index) => {
      console.log(`${index + 1}. ${eventType.displayName}`);
      console.log(`   Name: ${eventType.name}`);
      console.log(`   Delegate Descriptor ID: ${eventType.delegateDescriptorId}`);
      
      if (eventType.schema && eventType.properties) {
        console.log(`   Schema Properties:`);
        
        Object.keys(eventType.properties).forEach(propName => {
          const prop = eventType.properties![propName];
          const isRequired = (eventType.requiredProperties || []).includes(propName);
          const marker = isRequired ? '(REQUIRED)' : '(optional)';
          
          let typeInfo = prop.type || 'unknown';
          if (prop.enum) {
            typeInfo += ` [${prop.enum.join('|')}]`;
          }
          if (prop.default !== undefined) {
            typeInfo += ` default: ${JSON.stringify(prop.default)}`;
          }
          
          console.log(`     - ${propName}: ${typeInfo} ${marker}`);
        });
      } else if (eventType.schema) {
        console.log(`   Schema: Available (no properties extracted)`);
      }
      console.log();
    });
    
    console.log('=== Example Event Configuration ===\n');
    
    if (formattedEvents.length > 0) {
      const evt = formattedEvents[0];
      const exampleConfig: any = {
        eventType: evt.name,
        method: 'specificEvent',
        specificEvent: 'pageView',
        scope: 'all'
      };
      
      // Add required properties from schema if available
      if (evt.requiredProperties && evt.requiredProperties.length > 0) {
        evt.requiredProperties.forEach(propName => {
          if (!exampleConfig.hasOwnProperty(propName)) {
            const prop = evt.properties?.[propName];
            if (prop?.default !== undefined) {
              exampleConfig[propName] = prop.default;
            } else if (prop?.enum && prop.enum.length > 0) {
              exampleConfig[propName] = prop.enum[0];
            }
          }
        });
      }
      
      console.log('Use this configuration:');
      console.log(JSON.stringify(exampleConfig, null, 2));
    }
    
    console.log('\n=== Diagnostic Complete ===\n');
    
    return {
      success: true,
      extensionId: extensionId,
      packageName: packageName,
      eventTypes: formattedEvents
    };
    
  } catch (error: any) {
    console.error('[Event Diagnostic] ✗ Diagnostic failed:', error.message);
    return { success: false, error: error.message };
  }
};

// ============================================================================
// STEP 2: Discover Action Types from Core Extension
// ============================================================================

export const discoverCoreActionTypes = async (propertyId: string): Promise<{ extensionId: string; actions: ActionType[] }> => {
  try {
    console.log('[Rule Discovery] Discovering Core extension action types...');
    
    // Get all extensions for the property
    const extResponse = await reactorApi.get(`/properties/${propertyId}/extensions`);
    const extensions = extResponse.data.data;
    
    // Find Core extension
    const coreExt = extensions.find((ext: any) =>
      ext.attributes.name === 'core' ||
      ext.attributes.name === 'kessel-core' ||
      ext.attributes.display_name === 'Core' ||
      ext.attributes.display_name?.toLowerCase().includes('core')
    );
    
    if (!coreExt) {
      throw new Error('Core extension not found on this property');
    }
    
    console.log('[Rule Discovery] Found Core extension:', coreExt.id);
    console.log('[Rule Discovery] Core extension name:', coreExt.attributes.name);
    
    const packageId = coreExt.relationships?.extension_package?.data?.id ||
                      coreExt.relationships?.updated_with_extension_package?.data?.id;
    
    if (!packageId) {
      throw new Error('Could not find extension package ID for Core extension');
    }
    
    // Get package details
    const packageDetails = await getExtensionPackageDetails(packageId);
    const packageName = packageDetails.attributes.name;
    
    console.log('[Rule Discovery] Core package name:', packageName);
    
    // Extract action types
    const actionTypes = packageDetails.attributes.actions || [];
    
    if (actionTypes.length === 0) {
      console.warn('[Rule Discovery] No action types found in Core extension package');
      return { extensionId: coreExt.id, actions: [] };
    }
    
    // Format the discovered action types
    const formattedActions: ActionType[] = actionTypes.map((act: any) => {
      const delegateDescriptorId = `${packageName}::actions::${act.name}`;
      return {
        name: act.name,
        displayName: act.display_name || act.name.replace(/-/g, ' ').replace(/\b\w/g, (l: string) => l.toUpperCase()),
        delegateDescriptorId: delegateDescriptorId,
        schema: act.schema || null
      };
    });
    
    console.log(`[Rule Discovery] Discovered ${formattedActions.length} action types:`, formattedActions.map(a => a.name));
    
    return {
      extensionId: coreExt.id,
      actions: formattedActions
    };
  } catch (error: any) {
    console.error('[Rule Discovery] Error discovering Core action types:', error);
    throw error;
  }
};

// ============================================================================
// STEP 3: Create Rule Container
// ============================================================================

export const createRule = async (propertyId: string, ruleName: string, ruleConfig: RuleConfig = {}): Promise<any> => {
  try {
    console.log(`[Rule] Creating rule: ${ruleName}`);
    
    const payload = {
      data: {
        attributes: {
          name: ruleName,
          enabled: ruleConfig.enabled !== false
        },
        type: 'rules'
      }
    };
    
    const response = await reactorApi.post(`/properties/${propertyId}/rules`, payload);
    
    console.log(`[Rule] ✓ Rule created: ${response.data.data.id}`);
    
    return response.data.data;
  } catch (error: any) {
    console.error(`[Rule] ✗ Failed to create rule: ${ruleName}`, error);
    
    if (error.response?.status === 409) {
      const detail = error.response?.data?.errors?.[0]?.detail || 'Rule already exists';
      throw new Error(`Conflict: ${detail}`);
    } else if (error.response?.status === 400) {
      const detail = error.response?.data?.errors?.[0]?.detail || 'Invalid request parameters';
      throw new Error(`Bad Request: ${detail}`);
    }
    
    throw error;
  }
};

// ============================================================================
// STEP 4: Create Event Rule Component
// ============================================================================

export const createEventComponent = async (
  propertyId: string,
  ruleId: string,
  acdlExtensionId: string,
  eventConfig: EventConfig
): Promise<any> => {
  try {
    console.log('[Rule Component] Creating event component with config:', eventConfig);
    
    // Step 1: Discover available event types (uses cache if available)
    const availableEvents = await discoverACDLEventTypes(acdlExtensionId);
    
    if (availableEvents.length === 0) {
      throw new Error('No event types found in ACDL extension. Cannot create event component.');
    }
    
    // Step 2: Find matching event type using flexible matching
    const eventType = findMatchingEventType(
      availableEvents,
      eventConfig.eventType || 'data-pushed'
    );
    
    if (!eventType) {
      throw new Error(
        `Could not find matching event type for "${eventConfig.eventType}". ` +
        `Available: ${availableEvents.map(e => e.name).join(', ')}`
      );
    }
    
    console.log(`[Rule Component] Using event type: "${eventType.displayName}"`);
    console.log(`[Rule Component] Delegate descriptor ID: ${eventType.delegateDescriptorId}`);
    
    // Step 3: Build complete config with defaults
    const completeConfig: EventConfig = {
      method: eventConfig.method || 'specificEvent',
      specificEvent: eventConfig.specificEvent || '',
      scope: eventConfig.scope || 'all',
      eventType: eventConfig.eventType || '',
      ...(eventConfig as any).additionalSettings
    };
    
    // Step 3.5: Validate configuration
    validateACDLEventConfig(completeConfig);
    
    // Step 4: Build complete settings with all required properties
    const settings = buildEventSettings(eventType, completeConfig);
    
    console.log('[Rule Component] Final settings:', settings);
    
    // Step 5: Validate required properties are present
    if (eventType.requiredProperties && eventType.requiredProperties.length > 0) {
      const missingProps = eventType.requiredProperties.filter(
        prop => settings[prop] === undefined || settings[prop] === null
      );
      
      if (missingProps.length > 0) {
        throw new Error(
          `Missing required settings properties: ${missingProps.join(', ')}. ` +
          `Please provide these in eventConfig. Required: ${eventType.requiredProperties.join(', ')}`
        );
      }
    }
    
    // Step 6: Build payload
    const payload = {
      data: {
        attributes: {
          delegate_descriptor_id: eventType.delegateDescriptorId,
          name: `Event: ${eventConfig.specificEvent || 'Data Pushed'}`,
          order: (eventConfig as any).order || 0,
          rule_order: ((eventConfig as any).order || 0) * 1.0,
          settings: JSON.stringify(settings)
        },
        relationships: {
          extension: {
            data: {
              id: acdlExtensionId,
              type: 'extensions'
            }
          },
          rules: {
            data: [
              {
                id: ruleId,
                type: 'rules'
              }
            ]
          }
        },
        type: 'rule_components'
      }
    };
    
    console.log('[Rule Component] Event payload:');
    console.log('  Delegate Descriptor:', eventType.delegateDescriptorId);
    console.log('  Settings:', settings);
    console.log('  Payload:', JSON.stringify(payload, null, 2));
    
    // Step 7: Create via API
    const response = await reactorApi.post(`/properties/${propertyId}/rule_components`, payload);
    
    console.log(`[Rule Component] ✓ Event component created: ${response.data.data.id}`);
    
    return response.data.data;
  } catch (error: any) {
    console.error('[Rule Component] ✗ Failed to create event component:', error);
    
    // Enhanced error logging
    if (error.response?.status === 409) {
      const errorDetail = error.response?.data?.errors?.[0]?.detail || 'Conflict';
      console.error('[Rule Component] Conflict error details:', error.response?.data);
      throw new Error(`Conflict: ${errorDetail}. Please check the delegate descriptor ID.`);
    } else if (error.response?.status === 422) {
      const errorDetail = error.response?.data?.errors?.[0]?.detail || 'Validation failed';
      const errorCode = error.response?.data?.errors?.[0]?.code || '';
      console.error('[Rule Component] Validation error:', error.response?.data);
      
      // Special handling for invalid-settings errors
      if (errorCode === 'invalid-settings') {
        throw new Error(
          `${errorDetail}. Settings provided: ${JSON.stringify(error.config?.data?.attributes?.settings || 'unknown')}. ` +
          `Required properties: ${error.response?.data?.errors?.[0]?.meta?.required?.join(', ') || 'unknown'}. ` +
          `Please check the event type schema.`
        );
      }
      
      throw new Error(`Validation Error (${errorCode}): ${errorDetail}`);
    }
    
    throw error;
  }
};

// ============================================================================
// STEP 5: Create Action Rule Component
// ============================================================================

export const createActionComponent = async (
  propertyId: string,
  ruleId: string,
  coreExtensionId: string,
  actionConfig: ActionConfig
): Promise<any> => {
  try {
    console.log('[Rule Component] Creating action component...');
    
    // Discover available action types
    const coreActionInfo = await discoverCoreActionTypes(propertyId);
    const actionTypes = coreActionInfo.actions;
    
    // Find custom code action type
    let actionType = actionTypes.find(act =>
      act.name.toLowerCase().includes('custom') && act.name.toLowerCase().includes('code')
    );
    
    if (!actionType) {
      actionType = actionTypes.find(act => act.name === 'custom-code');
    }
    
    // Try exact match
    if (!actionType) {
      actionType = actionTypes.find(act => act.name.toLowerCase() === actionConfig.actionType.toLowerCase());
    }
    
    if (!actionType) {
      throw new Error(
        `Action type "${actionConfig.actionType}" not found. ` +
        `Available: ${actionTypes.map(a => a.name).join(', ')}`
      );
    }
    
    console.log(`[Rule Component] Using action type: ${actionType.displayName} (${actionType.delegateDescriptorId})`);
    
    // Build settings for custom code
    const settings = {
      source: actionConfig.code,
      language: actionConfig.language || 'javascript'
    };
    
    const order = actionConfig.order || 0;
    
    const payload = {
      data: {
        attributes: {
          delegate_descriptor_id: actionType.delegateDescriptorId,
          name: `Action: ${actionConfig.name || 'Custom Code'}`,
          order: order,
          rule_order: (order + 50.0),
          settings: JSON.stringify(settings)
        },
        relationships: {
          extension: {
            data: {
              id: coreExtensionId,
              type: 'extensions'
            }
          },
          rules: {
            data: [
              {
                id: ruleId,
                type: 'rules'
              }
            ]
          }
        },
        type: 'rule_components'
      }
    };
    
    console.log('[Rule Component] Action payload:', JSON.stringify(payload, null, 2));
    
    const response = await reactorApi.post(`/properties/${propertyId}/rule_components`, payload);
    
    console.log(`[Rule Component] ✓ Action component created: ${response.data.data.id}`);
    
    return response.data.data;
  } catch (error: any) {
    console.error('[Rule Component] ✗ Failed to create action component:', error);
    throw error;
  }
};

// ============================================================================
// STEP 6: Create Complete Global Page Load Rule
// ============================================================================

interface GlobalRuleEventConfig {
  eventKey?: string;
  method?: 'allData' | 'allEvents' | 'specificEvent';
  scope?: 'all' | 'future' | 'past';
}

export const createGlobalPageLoadRule = async (
  propertyId: string,
  ruleName: string = 'Global - Page Load',
  eventConfig?: GlobalRuleEventConfig
): Promise<CompleteRule> => {
  // Extract event configuration with defaults
  const eventKey = eventConfig?.eventKey || 'pageView';
  const method: 'allData' | 'allEvents' | 'specificEvent' = eventConfig?.method || 'specificEvent';
  const scope: 'all' | 'future' | 'past' = eventConfig?.scope || 'all';
  
  console.log(`\n=== Creating Global Page Load Rule: ${ruleName} ===\n`);
  console.log('[Global Rule] Event Configuration:');
  console.log('  Event Key:', eventKey);
  console.log('  Method:', method);
  console.log('  Scope:', scope);
  console.log();
  
  try {
    // Step 1: Get ACDL Extension ID
    console.log('[Global Rule] Step 1: Getting ACDL extension...');
    const acdlExtensionId = await getACDLExtensionId(propertyId);
    console.log(`[Global Rule] ✓ ACDL Extension: ${acdlExtensionId}\n`);
    
    // Step 1.5: Run diagnostic to verify event types are discoverable
    console.log('[Global Rule] Step 1.5: Verifying ACDL event types...');
    const diagnostic = await diagnoseACDLEvents(acdlExtensionId);
    
    if (!diagnostic.success || !diagnostic.eventTypes || diagnostic.eventTypes.length === 0) {
      throw new Error(
        `Failed to discover ACDL event types. Cannot create rule. ` +
        `Error: ${diagnostic.error || 'Unknown error'}`
      );
    }
    
    console.log(`[Global Rule] ✓ Found ${diagnostic.eventTypes.length} event type(s)\n`);
    
    // Step 2: Get Core Extension ID
    console.log('[Global Rule] Step 2: Getting Core extension...');
    const coreInfo = await discoverCoreActionTypes(propertyId);
    const coreExtensionId = coreInfo.extensionId;
    console.log(`[Global Rule] ✓ Core Extension: ${coreExtensionId}\n`);
    
    // Step 3: Create Rule Container
    console.log('[Global Rule] Step 3: Creating rule container...');
    const rule = await createRule(propertyId, ruleName, { enabled: true });
    const ruleId = rule.id;
    console.log(`[Global Rule] ✓ Rule created: ${ruleId}`);
    
    // Step 3.5: Revise rule immediately (required before adding to library)
    console.log('[Global Rule] Revising rule...');
    let revisedRule;
    try {
      revisedRule = await reviseResource('rules', ruleId);
      console.log(`[Global Rule] ✓ Rule revised successfully\n`);
    } catch (reviseError: any) {
      console.warn(`[Global Rule] ⚠ Failed to revise rule: ${reviseError.message}`);
      console.warn(`[Global Rule]   The rule may need manual revision before adding to library\n`);
      // Continue with original rule - revision can happen later
      revisedRule = rule;
    }
    
    // Step 4: Create Event Component (ACDL Data Pushed - with specified event key)
    console.log(`[Global Rule] Step 4: Creating event component (Data Pushed - ${eventKey})...`);
    const eventComponent = await createEventComponent(
      propertyId,
      ruleId,
      acdlExtensionId,
      {
        eventType: 'data-pushed',
        method: method,
        specificEvent: eventKey,
        scope: scope
      }
    );
    console.log(`[Global Rule] ✓ Event component created: ${eventComponent.id}\n`);
    
    // Step 5: Create Action Component (Console Log)
    console.log('[Global Rule] Step 5: Creating action component (Console Log)...');
    
    // Generate console log code with event key
    const consoleLogCode = `console.log('Rule fired: ${ruleName}');
console.log('Event Key: ${eventKey}');
console.log('Data Layer State:', window.adobeDataLayer ? window.adobeDataLayer.getState() : 'ACDL not available');`;
    
    const actionComponent = await createActionComponent(
      propertyId,
      ruleId,
      coreExtensionId,
      {
        actionType: 'custom-code',
        name: 'Log Rule Execution',
        language: 'javascript',
        code: consoleLogCode,
        order: 0
      }
    );
    console.log(`[Global Rule] ✓ Action component created: ${actionComponent.id}\n`);
    
    // Step 6: Return complete rule details
    // Use the revised rule (or original if revision failed)
    // The ID doesn't change after revision - use the same ID when adding to library
    const completeRule: CompleteRule = {
      rule: revisedRule || rule,
      components: {
        events: [eventComponent],
        conditions: [],
        actions: [actionComponent]
      }
    };
    
    console.log('[Global Rule] === Rule Creation Complete ===');
    console.log('[Global Rule] Rule ID:', rule.id);
    console.log('[Global Rule] Revision number:', revisedRule?.attributes?.revision_number || 'unknown');
    console.log('[Global Rule] Dirty:', revisedRule?.attributes?.dirty !== undefined ? revisedRule.attributes.dirty : 'unknown');
    console.log('[Global Rule] Event Key:', eventKey);
    console.log('[Global Rule] Event Components:', completeRule.components.events.length);
    console.log('[Global Rule] Condition Components:', completeRule.components.conditions.length);
    console.log('[Global Rule] Action Components:', completeRule.components.actions.length);
    console.log();
    
    return completeRule;
    
  } catch (error: any) {
    console.error('[Global Rule] ✗ Failed to create Global Page Load rule:', error);
    throw error;
  }
};

// ============================================================================
// LIBRARY CREATION AND BUILD FUNCTIONS
// ============================================================================

export interface LibraryResourceIds {
  extensions?: string[];
  dataElements?: string[];
  rules?: string[];
}

/**
 * Gets the development environment for a property
 * Required for assigning library to an environment
 */
export const getDevelopmentEnvironment = async (propertyId: string): Promise<any> => {
  console.log('[Library] Getting development environment...');
  
  try {
    const response = await reactorApi.get(`/properties/${propertyId}/environments`);
    const environments = response.data.data || [];
    
    // Find development environment
    const devEnv = environments.find((env: any) => 
      env.attributes.stage === 'development'
    );
    
    if (!devEnv) {
      throw new Error('Development environment not found. Create one in the UI first.');
    }
    
    console.log('[Library] ✓ Found development environment:', devEnv.id);
    console.log('[Library]   Name:', devEnv.attributes.name);
    console.log('[Library]   Stage:', devEnv.attributes.stage);
    
    return devEnv;
  } catch (error: any) {
    console.error('[Library] ✗ Failed to get development environment:', error);
    throw error;
  }
};

/**
 * Creates a new library in development state
 */
export const createLibrary = async (
  propertyId: string,
  libraryName: string
): Promise<any> => {
  console.log(`[Library] Creating library: ${libraryName}`);
  
  try {
    const payload = {
      data: {
        attributes: {
          name: libraryName
        },
        type: 'libraries'
      }
    };
    
    const response = await reactorApi.post(`/properties/${propertyId}/libraries`, payload);
    const library = response.data.data;
    
    console.log('[Library] ✓ Library created:', library.id);
    console.log('[Library]   State:', library.attributes.state);
    
    return library;
  } catch (error: any) {
    console.error('[Library] ✗ Failed to create library:', error);
    throw error;
  }
};

/**
 * Adds data elements to a library
 * Note: dataElementIds are original data element IDs (not revision IDs)
 * Resources are revised immediately after creation, so we use the original IDs
 * The ID doesn't change after revision - the revision happens in-place
 */
export const addDataElementsToLibrary = async (
  libraryId: string,
  dataElementIds: string[]
): Promise<void> => {
  if (dataElementIds.length === 0) {
    console.log('[Library] No data elements to add');
    return;
  }
  
  console.log(`[Library] Adding ${dataElementIds.length} data elements to library...`);
  console.log(`[Library] Data Element IDs:`, dataElementIds);
  
  try {
    // Use original data element IDs (resources are already revised)
    const payload = {
      data: dataElementIds.map(id => ({
        id: id,
        type: 'data_elements'
      }))
    };
    
    console.log(`[Library] Data Elements payload:`, JSON.stringify(payload, null, 2));
    const response = await reactorApi.post(`/libraries/${libraryId}/relationships/data_elements`, payload);
    
    // Check response status - 204 No Content or 200 OK are both success
    if (response.status === 204 || response.status === 200) {
      console.log(`[Library] ✓ Added ${dataElementIds.length} data elements to library`);
      if (response.data) {
        console.log(`[Library] Response:`, response.data);
      }
      return;
    } else {
      console.warn(`[Library] Unexpected response status: ${response.status}`);
    }
  } catch (error: any) {
    // Check if error is about data elements needing revision
    if (error.response?.data?.errors) {
      const errors = error.response.data.errors;
      const revisionErrors = errors.filter((err: any) => 
        err.code === 'invalid-data_element' && err.detail?.includes('needs to be revised')
      );
      
      if (revisionErrors.length > 0) {
        console.error(`[Library] ✗ ${revisionErrors.length} data element(s) still need revision`);
        revisionErrors.forEach((err: any) => {
          console.error(`[Library]   Error: ${err.detail}`);
        });
        throw new Error(`Some data elements need revision. Please ensure all data elements are revised before adding to library.`);
      }
    }
    
    console.error('[Library] ✗ Failed to add data elements:', error);
    if (error.response) {
      console.error('[Library] Response status:', error.response.status);
      console.error('[Library] Response data:', error.response.data);
    } else {
      console.error('[Library] Error details:', error.message);
    }
    throw error;
  }
};

/**
 * Adds all changed resources to a library (replicates "Add All Changed Resources" UI functionality)
 * This function:
 * 1. Fetches all resources from the property
 * 2. Identifies resources that are "dirty" or modified
 * 3. Automatically revises them if needed
 * 4. Adds them to the library
 * 
 * This mimics the UI's "Add All Changed Resources" button behavior
 */
export const addAllChangedResourcesToLibrary = async (
  propertyId: string,
  libraryId: string
): Promise<{
  extensions: { added: number; skipped: number };
  dataElements: { added: number; skipped: number };
  rules: { added: number; skipped: number };
}> => {
  console.log(`\n╔════════════════════════════════════════════════════════════════════╗`);
  console.log(`║  ADD ALL CHANGED RESOURCES TO LIBRARY                              ║`);
  console.log(`╚════════════════════════════════════════════════════════════════════╝`);
  console.log(`[Add Changed] Property ID: ${propertyId}`);
  console.log(`[Add Changed] Library ID: ${libraryId}`);
  console.log(`[Add Changed] This replicates the UI's "Add All Changed Resources" functionality`);
  
  const results = {
    extensions: { added: 0, skipped: 0 },
    dataElements: { added: 0, skipped: 0 },
    rules: { added: 0, skipped: 0 }
  };
  
  try {
    // Step 1: Fetch all resources and identify changed ones
    console.log(`\n[Add Changed] ──────────────────────────────────────────────────────────`);
    console.log(`[Add Changed] STEP 1: IDENTIFYING CHANGED RESOURCES`);
    console.log(`[Add Changed] ──────────────────────────────────────────────────────────`);
    
    // Fetch all extensions
    console.log(`[Add Changed] Fetching all extensions from property...`);
    const extResponse = await reactorApi.get(`/properties/${propertyId}/extensions`, {
      params: { 'page[size]': 100 }
    });
    const allExtensions = extResponse.data.data || [];
    
    // Fetch all data elements
    console.log(`[Add Changed] Fetching all data elements from property...`);
    const deResponse = await reactorApi.get(`/properties/${propertyId}/data_elements`, {
      params: { 'page[size]': 100 }
    });
    const allDataElements = deResponse.data.data || [];
    
    // Fetch all rules
    console.log(`[Add Changed] Fetching all rules from property...`);
    const rulesResponse = await reactorApi.get(`/properties/${propertyId}/rules`, {
      params: { 'page[size]': 100 }
    });
    const allRules = rulesResponse.data.data || [];
    
    console.log(`[Add Changed] Found ${allExtensions.length} extensions, ${allDataElements.length} data elements, ${allRules.length} rules`);
    
    // Step 2: Collect all resource IDs (the UI "Add All Changed Resources" adds ALL resources)
    console.log(`\n[Add Changed] ──────────────────────────────────────────────────────────`);
    console.log(`[Add Changed] STEP 2: COLLECTING ALL RESOURCE IDs`);
    console.log(`[Add Changed] ──────────────────────────────────────────────────────────`);
    
    const allExtensionIds = allExtensions.map((ext: any) => ext.id);
    const allDataElementIds = allDataElements.map((de: any) => de.id);
    const allRuleIds = allRules.map((rule: any) => rule.id);
    
    console.log(`[Add Changed] Collected: ${allExtensionIds.length} extensions, ${allDataElementIds.length} data elements, ${allRuleIds.length} rules`);
    
    // Step 3: Automatically revise resources that need it (dirty=true)
    console.log(`\n[Add Changed] ──────────────────────────────────────────────────────────`);
    console.log(`[Add Changed] STEP 3: REVISING RESOURCES THAT NEED IT`);
    console.log(`[Add Changed] ──────────────────────────────────────────────────────────`);
    
    // Identify and revise extensions that are dirty
    const extensionsToRevise: string[] = [];
    for (const ext of allExtensions) {
      if (ext.attributes?.dirty === true) {
        extensionsToRevise.push(ext.id);
        console.log(`[Add Changed] Extension ${ext.id} is dirty, will revise...`);
      }
    }
    
    // Revise dirty extensions
    for (const extId of extensionsToRevise) {
      try {
        await reviseResource('extensions', extId);
        console.log(`[Add Changed] ✓ Revised extension ${extId}`);
      } catch (error: any) {
        console.error(`[Add Changed] ✗ Failed to revise extension ${extId}: ${error.message}`);
      }
    }
    
    // Identify and revise data elements that are dirty
    const dataElementsToRevise: string[] = [];
    for (const de of allDataElements) {
      if (de.attributes?.dirty === true) {
        dataElementsToRevise.push(de.id);
        console.log(`[Add Changed] Data element ${de.id} is dirty, will revise...`);
      }
    }
    
    // Revise dirty data elements
    for (const deId of dataElementsToRevise) {
      try {
        await reviseResource('data_elements', deId);
        console.log(`[Add Changed] ✓ Revised data element ${deId}`);
      } catch (error: any) {
        console.error(`[Add Changed] ✗ Failed to revise data element ${deId}: ${error.message}`);
      }
    }
    
    // Identify and revise rules that are dirty
    const rulesToRevise: string[] = [];
    for (const rule of allRules) {
      if (rule.attributes?.dirty === true) {
        rulesToRevise.push(rule.id);
        console.log(`[Add Changed] Rule ${rule.id} is dirty, will revise...`);
      }
    }
    
    // Revise dirty rules
    for (const ruleId of rulesToRevise) {
      try {
        await reviseResource('rules', ruleId);
        console.log(`[Add Changed] ✓ Revised rule ${ruleId}`);
      } catch (error: any) {
        console.error(`[Add Changed] ✗ Failed to revise rule ${ruleId}: ${error.message}`);
      }
    }
    
    // Step 4: Add ALL resources to library (like UI's "Add All Changed Resources")
    console.log(`\n[Add Changed] ──────────────────────────────────────────────────────────`);
    console.log(`[Add Changed] STEP 4: ADDING ALL RESOURCES TO LIBRARY`);
    console.log(`[Add Changed] ──────────────────────────────────────────────────────────`);
    
    // Add all extensions
    if (allExtensionIds.length > 0) {
      try {
        const extResult = await addExtensionsToLibrary(libraryId, allExtensionIds);
        results.extensions.added = extResult.added;
        results.extensions.skipped = extResult.skipped;
      } catch (error: any) {
        console.error(`[Add Changed] ✗ Failed to add extensions: ${error.message}`);
      }
    }
    
    // Add all data elements
    if (allDataElementIds.length > 0) {
      try {
        await addDataElementsToLibrary(libraryId, allDataElementIds);
        results.dataElements.added = allDataElementIds.length;
      } catch (error: any) {
        console.error(`[Add Changed] ✗ Failed to add data elements: ${error.message}`);
      }
    }
    
    // Add all rules
    if (allRuleIds.length > 0) {
      try {
        await addRulesToLibrary(libraryId, allRuleIds);
        results.rules.added = allRuleIds.length;
      } catch (error: any) {
        console.error(`[Add Changed] ✗ Failed to add rules: ${error.message}`);
      }
    }
    
    console.log(`\n[Add Changed] ──────────────────────────────────────────────────────────`);
    console.log(`[Add Changed] ✓ COMPLETE - SUMMARY`);
    console.log(`[Add Changed] ──────────────────────────────────────────────────────────`);
    console.log(`[Add Changed] Extensions: ${results.extensions.added} added, ${results.extensions.skipped} skipped`);
    console.log(`[Add Changed] Data Elements: ${results.dataElements.added} added, ${results.dataElements.skipped} skipped`);
    console.log(`[Add Changed] Rules: ${results.rules.added} added, ${results.rules.skipped} skipped`);
    console.log(`╚════════════════════════════════════════════════════════════════════╝\n`);
    
    return results;
    
  } catch (error: any) {
    console.error(`[Add Changed] ✗ Failed to add all changed resources: ${error.message}`);
    throw error;
  }
};

/**
 * Adds extensions to a library
 * Filters out extensions that need revision if they cause errors
 */
export const addExtensionsToLibrary = async (
  libraryId: string,
  extensionIds: string[]
): Promise<{ added: number; skipped: number; skippedIds: string[] }> => {
  if (extensionIds.length === 0) {
    console.log('[Library] No extensions to add');
    return { added: 0, skipped: 0, skippedIds: [] };
  }
  
  console.log(`\n╔════════════════════════════════════════════════════════════════════╗`);
  console.log(`║  ADDING EXTENSIONS TO LIBRARY                                      ║`);
  console.log(`╚════════════════════════════════════════════════════════════════════╝`);
  console.log(`[Library] Library ID: ${libraryId}`);
  console.log(`[Library] Number of extensions to add: ${extensionIds.length}`);
  console.log(`[Library] Extension IDs:`, extensionIds);
  
  // Diagnostic: Check state of each extension before adding
  console.log(`\n[Library] ──────────────────────────────────────────────────────────`);
  console.log(`[Library] STEP 1: CHECKING EXTENSION STATES BEFORE ADDING`);
  console.log(`[Library] ──────────────────────────────────────────────────────────`);
  console.log(`[Library] Verifying each extension is ready for library addition...`);
  for (const extId of extensionIds) {
    try {
      const extResponse = await reactorApi.get(`/extensions/${extId}`);
      const ext = extResponse.data.data;
      const packageId = ext?.relationships?.extension_package?.data?.id;
      
      console.log(`[Library] Extension ${extId}:`);
      console.log(`[Library]   dirty: ${ext?.attributes?.dirty} ${ext?.attributes?.dirty === false ? '✓ (ready)' : '✗ (needs revision)'}`);
      console.log(`[Library]   revision_number: ${ext?.attributes?.revision_number} ${ext?.attributes?.revision_number === 0 ? '(may be 0 for catalog extensions - this is OK if dirty=false)' : ''}`);
      console.log(`[Library]   status: ${ext?.attributes?.status || 'undefined'}`);
      console.log(`[Library]   package_id: ${packageId}`);
      
      // Check package status if we have a package ID
      if (packageId) {
        try {
          const pkgResponse = await reactorApi.get(`/extension_packages/${packageId}`);
          const pkg = pkgResponse.data?.data;
          const pkgStatus = pkg?.attributes?.status;
          console.log(`[Library]   package_status: ${pkgStatus} ${pkgStatus === 'succeeded' ? '✓' : '⚠'}`);
        } catch (pkgError: any) {
          console.warn(`[Library]   Could not fetch package status: ${pkgError.message}`);
        }
      }
      
      // Check for revision relationship (some extensions may need this)
      const revisionRelationshipId = ext?.relationships?.revision?.data?.id;
      if (revisionRelationshipId) {
        console.log(`[Library]   revision_relationship: ${revisionRelationshipId} ✓`);
      } else {
        console.log(`[Library]   revision_relationship: none (may be normal for catalog extensions)`);
      }
      
      // Summary check
      const isReady = ext?.attributes?.dirty === false;
      console.log(`[Library]   Ready for library: ${isReady ? '✓ YES' : '✗ NO'} (dirty must be false)`);
      
      // Diagnostic: If dirty is false but we still get errors, log this
      if (isReady && revisionRelationshipId === undefined) {
        console.log(`[Library]   ⚠ Note: dirty=false but no revision relationship - library API may still reject`);
      }
    } catch (extError: any) {
      console.error(`[Library]   Could not fetch extension ${extId}: ${extError.message}`);
    }
  }
  console.log(`[Library] ──────────────────────────────────────────────────────────`);
  
  const skippedIds: string[] = [];
  let addedCount = 0;
  
  // Try adding all extensions at once first
  try {
    console.log(`\n[Library] ──────────────────────────────────────────────────────────`);
    console.log(`[Library] STEP 2: MAKING API CALL TO ADD EXTENSIONS`);
    console.log(`[Library] ──────────────────────────────────────────────────────────`);
    const payload = {
      data: extensionIds.map(id => ({
        id: id,
        type: 'extensions'
      }))
    };
    
    console.log(`[Library] POST URL: /libraries/${libraryId}/relationships/extensions`);
    console.log(`[Library] Request Payload:`, JSON.stringify(payload, null, 2));
    console.log(`[Library] Making API call...`);
    
    const response = await reactorApi.post(`/libraries/${libraryId}/relationships/extensions`, payload);
    
    console.log(`\n[Library] ──────────────────────────────────────────────────────────`);
    console.log(`[Library] ✓ API CALL SUCCEEDED`);
    console.log(`[Library] ──────────────────────────────────────────────────────────`);
    console.log(`[Library] Response Status: ${response.status}`);
    console.log(`[Library] Response Data:`, response.data ? JSON.stringify(response.data, null, 2) : 'No data');
    
    // Check response status - 204 No Content or 200 OK are both success
    if (response.status === 204 || response.status === 200) {
      console.log(`[Library] ✓ Added ${extensionIds.length} extensions to library`);
      if (response.data) {
        console.log(`[Library] Response:`, response.data);
      }
      return { added: extensionIds.length, skipped: 0, skippedIds: [] };
    } else {
      console.warn(`[Library] Unexpected response status: ${response.status}`);
    }
  } catch (error: any) {
    console.log(`\n[Library] ──────────────────────────────────────────────────────────`);
    console.log(`[Library] ✗ API CALL FAILED - WELL-DEFINED ERROR HANDLING REQUIRED`);
    console.log(`[Library] ──────────────────────────────────────────────────────────`);
    // Log the full error response first for debugging
    console.error(`[Library] Response Status: ${error.response?.status || 'unknown'}`);
    console.error(`[Library] Error Message: ${error.message || 'Unknown error'}`);
    console.error(`[Library] Full Error Response:`, JSON.stringify(error.response?.data || error.message, null, 2));
    
    // Check if error is about extensions needing revision
    if (error.response?.data?.errors) {
      const errors = error.response.data.errors;
      
      // Log all errors for debugging
      console.log(`\n[Library] ──────────────────────────────────────────────────────────`);
      console.log(`[Library] ERROR ANALYSIS`);
      console.log(`[Library] ──────────────────────────────────────────────────────────`);
      console.log(`[Library] Total errors: ${errors.length}`);
      errors.forEach((err: any, index: number) => {
        console.log(`\n[Library] Error #${index + 1}:`);
        console.log(`[Library]   Code: ${err.code}`);
        console.log(`[Library]   Title: ${err.title}`);
        console.log(`[Library]   Detail: ${err.detail}`);
        console.log(`[Library]   Full error:`, JSON.stringify(err, null, 2));
      });
      
      const revisionErrors = errors.filter((err: any) => 
        err.code === 'invalid-extension' && err.detail?.includes('needs to be revised')
      );
      
      if (revisionErrors.length > 0) {
        console.warn(`[Library] ⚠ ${revisionErrors.length} extension(s) need revision`);
        console.warn(`[Library] This is unexpected - we just revised these extensions!`);
        console.warn(`[Library] Checking if revision actually succeeded...`);
        
        // Extract extension IDs that need revision from error details
        // Error format: "Extension EX... is invalid because it needs to be revised"
        revisionErrors.forEach((err: any) => {
          const detail = err.detail || '';
          console.log(`[Library]   Revision error detail: ${detail}`);
          
          // Match "Extension EX..." format
          const match = detail.match(/Extension (EX[a-zA-Z0-9]+)/);
          if (match && match[1]) {
            const extId = match[1];
            skippedIds.push(extId);
            console.log(`[Library]   Extension ID from error: ${extId}`);
            console.log(`[Library]   Skipping extension that needs revision: ${extId}`);
            
            // Try to fetch the extension and check its actual state
            console.log(`[Library]   Fetching extension ${extId} to verify its state...`);
            reactorApi.get(`/extensions/${extId}`)
              .then((fetchResponse: any) => {
                const ext = fetchResponse.data.data;
                console.log(`[Library]   Extension ${extId} current state:`, {
                  dirty: ext.attributes?.dirty,
                  revision_number: ext.attributes?.revision_number,
                  status: ext.attributes?.status
                });
              })
              .catch((fetchError: any) => {
                console.error(`[Library]   Failed to fetch extension ${extId}:`, fetchError.message);
              });
          } else {
            // Fallback: try to extract from source pointer if available
            const pointer = err.source?.pointer;
            if (pointer) {
              console.log(`[Library]   Error pointer: ${pointer}`);
            }
            console.log(`[Library]   Could not extract extension ID from error: ${detail}`);
          }
        });
        
        // Try adding extensions individually to identify which ones are ready
        const extensionsToAdd = extensionIds.filter(id => !skippedIds.includes(id));
        
        if (extensionsToAdd.length > 0) {
          console.log(`[Library] Adding ${extensionsToAdd.length} extensions individually to verify they're ready...`);
          
          // Add extensions one by one to identify any that still need revision
          const successfullyAdded: string[] = [];
          const stillNeedingRevision: string[] = [];
          
          for (const extId of extensionsToAdd) {
            try {
              const individualPayload = {
                data: [{
                  id: extId,
                  type: 'extensions'
                }]
              };
              
              const individualResponse = await reactorApi.post(`/libraries/${libraryId}/relationships/extensions`, individualPayload);
              
              if (individualResponse.status === 204 || individualResponse.status === 200) {
                successfullyAdded.push(extId);
                console.log(`[Library]   ✓ Added extension: ${extId}`);
              }
            } catch (individualError: any) {
              if (individualError.response?.data?.errors) {
                const individualErrors = individualError.response.data.errors;
                const hasRevisionError = individualErrors.some((err: any) => 
                  err.code === 'invalid-extension' && err.detail?.includes('needs to be revised')
                );
                
                if (hasRevisionError) {
                  stillNeedingRevision.push(extId);
                  skippedIds.push(extId);
                  console.log(`[Library]   ⚠ Extension still needs revision: ${extId}`);
                } else {
                  console.error(`[Library]   ✗ Failed to add extension ${extId}:`, individualError.response?.data);
                  throw individualError;
                }
              } else {
                console.error(`[Library]   ✗ Failed to add extension ${extId}:`, individualError.message);
                throw individualError;
              }
            }
          }
          
          addedCount = successfullyAdded.length;
          console.log(`[Library] ✓ Added ${addedCount} extensions to library (skipped ${skippedIds.length} that need revision)`);
          
          if (stillNeedingRevision.length > 0) {
            console.log(`[Library]   Extensions still needing revision: ${stillNeedingRevision.join(', ')}`);
          }
          
          return { added: addedCount, skipped: skippedIds.length, skippedIds };
        } else {
          console.error('[Library] ✗ All extensions need revision. Cannot add any extensions to library.');
          throw new Error(`All ${extensionIds.length} extensions need revision and cannot be added to the library. Please wait for extensions to be revised or revise them manually.`);
        }
      } else {
        // Different error, throw it
        console.error('[Library] ✗ Failed to add extensions:', error);
        if (error.response) {
          console.error('[Library] Response status:', error.response.status);
          console.error('[Library] Response data:', error.response.data);
        } else {
          console.error('[Library] Error details:', error.message);
        }
        throw error;
      }
    } else {
      // No structured error response, throw it
      console.error('[Library] ✗ Failed to add extensions:', error);
      if (error.response) {
        console.error('[Library] Response status:', error.response.status);
        console.error('[Library] Response data:', error.response.data);
      } else {
        console.error('[Library] Error details:', error.message);
      }
      throw error;
    }
  }
  
  return { added: addedCount, skipped: skippedIds.length, skippedIds };
};

/**
 * Adds rules to a library
 * Note: ruleIds are original rule IDs (not revision IDs)
 * Resources are revised immediately after creation, so we use the original IDs
 * The ID doesn't change after revision - the revision happens in-place
 */
export const addRulesToLibrary = async (
  libraryId: string,
  ruleIds: string[]
): Promise<void> => {
  if (ruleIds.length === 0) {
    console.log('[Library] No rules to add');
    return;
  }
  
  console.log(`[Library] Adding ${ruleIds.length} rules to library...`);
  console.log(`[Library] Rule IDs:`, ruleIds);
  
  try {
    // Use original rule IDs (resources are already revised)
    const payload = {
      data: ruleIds.map(id => ({
        id: id,
        type: 'rules'
      }))
    };
    
    console.log(`[Library] Rules payload:`, JSON.stringify(payload, null, 2));
    const response = await reactorApi.post(`/libraries/${libraryId}/relationships/rules`, payload);
    
    // Check response status - 204 No Content or 200 OK are both success
    if (response.status === 204 || response.status === 200) {
      console.log(`[Library] ✓ Added ${ruleIds.length} rules to library`);
      if (response.data) {
        console.log(`[Library] Response:`, response.data);
      }
      return;
    } else {
      console.warn(`[Library] Unexpected response status: ${response.status}`);
    }
  } catch (error: any) {
    // Check if error is about rules needing revision
    if (error.response?.data?.errors) {
      const errors = error.response.data.errors;
      const revisionErrors = errors.filter((err: any) => 
        err.code === 'invalid-rule' && err.detail?.includes('needs to be revised')
      );
      
      if (revisionErrors.length > 0) {
        console.error(`[Library] ✗ ${revisionErrors.length} rule(s) still need revision`);
        revisionErrors.forEach((err: any) => {
          console.error(`[Library]   Error: ${err.detail}`);
        });
        throw new Error(`Some rules need revision. Please ensure all rules are revised before adding to library.`);
      }
    }
    
    console.error('[Library] ✗ Failed to add rules:', error);
    if (error.response) {
      console.error('[Library] Response status:', error.response.status);
      console.error('[Library] Response data:', error.response.data);
    } else {
      console.error('[Library] Error details:', error.message);
    }
    throw error;
  }
};

/**
 * Verifies library contents after adding resources
 * Returns counts of resources actually in the library
 */
export const verifyLibraryContents = async (libraryId: string): Promise<{
  extensions: number;
  dataElements: number;
  rules: number;
  empty: boolean;
}> => {
  console.log(`[Library] Verifying library contents for ${libraryId}...`);
  
  const results = {
    extensions: 0,
    dataElements: 0,
    rules: 0
  };
  
  // Check extensions
  try {
    const extResponse = await reactorApi.get(`/libraries/${libraryId}/extensions`);
    const extensions = extResponse.data.data || [];
    results.extensions = extensions.length;
    console.log(`[Library]   Extensions in library: ${results.extensions}`);
    if (results.extensions > 0) {
      extensions.forEach((ext: any) => {
        console.log(`[Library]     - ${ext.attributes.display_name || ext.attributes.name} (${ext.id})`);
      });
    }
  } catch (error: any) {
    console.error('[Library]   Error fetching library extensions:', error.message);
  }
  
  // Check data elements
  try {
    const deResponse = await reactorApi.get(`/libraries/${libraryId}/data_elements`);
    const dataElements = deResponse.data.data || [];
    results.dataElements = dataElements.length;
    console.log(`[Library]   Data Elements in library: ${results.dataElements}`);
    if (results.dataElements > 0) {
      dataElements.forEach((de: any) => {
        console.log(`[Library]     - ${de.attributes.name} (${de.id})`);
      });
    }
  } catch (error: any) {
    console.error('[Library]   Error fetching library data elements:', error.message);
  }
  
  // Check rules
  try {
    const rulesResponse = await reactorApi.get(`/libraries/${libraryId}/rules`);
    const rules = rulesResponse.data.data || [];
    results.rules = rules.length;
    console.log(`[Library]   Rules in library: ${results.rules}`);
    if (results.rules > 0) {
      rules.forEach((rule: any) => {
        console.log(`[Library]     - ${rule.attributes.name} (${rule.id})`);
      });
    }
  } catch (error: any) {
    console.error('[Library]   Error fetching library rules:', error.message);
  }
  
  const total = results.extensions + results.dataElements + results.rules;
  const empty = total === 0;
  
  if (empty) {
    console.error('[Library] ⚠ WARNING: Library is empty! No resources were added.');
  } else {
    console.log(`[Library] ✓ Library contains ${total} total resources`);
  }
  
  return {
    ...results,
    empty
  };
};

/**
 * Assigns an environment to a library
 * Required before building
 */
export const assignEnvironmentToLibrary = async (
  libraryId: string,
  environmentId: string
): Promise<void> => {
  console.log('[Library] Assigning environment to library...');
  
  try {
    const payload = {
      data: {
        id: environmentId,
        type: 'environments'
      }
    };
    
    await reactorApi.post(`/libraries/${libraryId}/relationships/environment`, payload);
    console.log('[Library] ✓ Environment assigned to library');
  } catch (error: any) {
    console.error('[Library] ✗ Failed to assign environment:', error);
    throw error;
  }
};

/**
 * Creates a build from a library
 * This compiles all resources into deployable code
 */
export const buildLibrary = async (libraryId: string): Promise<any> => {
  console.log('[Library] Building library...');
  
  try {
    const response = await reactorApi.post(`/libraries/${libraryId}/builds`, {});
    const build = response.data.data;
    
    console.log('[Library] ✓ Build initiated:', build.id);
    console.log('[Library]   Status:', build.attributes.status);
    
    return build;
  } catch (error: any) {
    console.error('[Library] ✗ Failed to build library:', error);
    throw error;
  }
};

/**
 * Polls build status until it succeeds or fails
 */
export const waitForBuildCompletion = async (
  buildId: string,
  maxWaitTime: number = 60000
): Promise<any> => {
  console.log('[Library] Waiting for build to complete...');
  
  const startTime = Date.now();
  const pollInterval = 2000; // Check every 2 seconds
  
  while (Date.now() - startTime < maxWaitTime) {
    try {
      const response = await reactorApi.get(`/builds/${buildId}`);
      const build = response.data.data;
      const status = build.attributes.status;
      
      console.log(`[Library]   Build status: ${status}`);
      
      if (status === 'succeeded') {
        console.log('[Library] ✓ Build completed successfully!');
        return build;
      }
      
      if (status === 'failed') {
        throw new Error('Build failed. Check the library configuration.');
      }
      
      // Still pending, wait and check again
      await new Promise(resolve => setTimeout(resolve, pollInterval));
    } catch (error: any) {
      if (error.message && error.message.includes('Build failed')) {
        throw error;
      }
      // If it's a network error, wait and retry
      await new Promise(resolve => setTimeout(resolve, pollInterval));
    }
  }
  
  throw new Error('Build timed out. It may still complete, check the UI.');
};

/**
 * Checks if an extension is ready to be added to a library
 * Extensions need to be in a "revised" state (published or saved)
 */
const isExtensionReady = async (extensionId: string): Promise<boolean> => {
  try {
    const response = await reactorApi.get(`/extensions/${extensionId}`);
    const extension = response.data.data;
    
    // Check if extension has a revision relationship (means it's been revised/published)
    // If extension has a revision, it's ready. Otherwise, it needs to be revised.
    const hasRevision = extension.relationships?.revision?.data?.id;
    const revisionId = extension.relationships?.revision?.data?.id;
    
    if (!hasRevision) {
      console.log(`[Library]   ⚠ Extension ${extensionId} needs to be revised`);
      return false;
    }
    
    return true;
  } catch (error: any) {
    console.warn(`[Library]   Could not check extension ${extensionId} status:`, error.message);
    // If we can't check, assume it's not ready to be safe
    return false;
  }
};

/**
 * Gets or creates a revision for a data element
 * Returns the revision ID if available
 * Uses getDataElementRevision which tries multiple methods to find the revision
 */
const getOrCreateDataElementRevision = async (dataElementId: string): Promise<string | null> => {
  try {
    console.log(`[Library]   Getting revision for data element ${dataElementId}...`);
    const revisionId = await getDataElementRevision(dataElementId);
    
    if (revisionId) {
      console.log(`[Library]   ✓ Data element ${dataElementId} has revision: ${revisionId}`);
      return revisionId;
    } else {
      console.warn(`[Library]   ⚠ No revision found for data element ${dataElementId}`);
      return null;
    }
  } catch (error: any) {
    console.warn(`[Library]   Could not get revision for data element ${dataElementId}:`, error.message);
    return null;
  }
};

/**
 * Gets or creates a revision for a rule
 * Returns the revision ID if available
 * Uses getRuleRevision which tries multiple methods to find the revision
 */
const getOrCreateRuleRevision = async (ruleId: string): Promise<string | null> => {
  try {
    console.log(`[Library]   Getting revision for rule ${ruleId}...`);
    const revisionId = await getRuleRevision(ruleId);
    
    if (revisionId) {
      console.log(`[Library]   ✓ Rule ${ruleId} has revision: ${revisionId}`);
      return revisionId;
    } else {
      console.warn(`[Library]   ⚠ No revision found for rule ${ruleId}`);
      return null;
    }
  } catch (error: any) {
    console.warn(`[Library]   Could not get revision for rule ${ruleId}:`, error.message);
    return null;
  }
};

/**
 * Collects all resource IDs from a property
 * Useful for building a library with all resources
 * Filters out extensions that need to be revised
 * Ensures data elements and rules have revisions
 */
export const getAllPropertyResources = async (propertyId: string): Promise<LibraryResourceIds> => {
  console.log(`\n╔════════════════════════════════════════════════════════════════════╗`);
  console.log(`║  COLLECTING ALL PROPERTY RESOURCES FOR LIBRARY                  ║`);
  console.log(`╚════════════════════════════════════════════════════════════════════╝`);
  console.log(`[Library] Property ID: ${propertyId}`);
  console.log(`[Library] Starting resource collection...`);
  
  const resources: LibraryResourceIds = {
    extensions: [],
    dataElements: [],
    rules: []
  };
  
  // Get extensions (with pagination support and revision check)
  try {
    console.log(`\n[Library] ──────────────────────────────────────────────────────────`);
    console.log(`[Library] COLLECTING EXTENSIONS`);
    console.log(`[Library] ──────────────────────────────────────────────────────────`);
    let pageNumber = 0;
    let hasMore = true;
    const allExtensions: string[] = [];
    const extensionsNeedingRevision: string[] = [];
    
    while (hasMore) {
      const extResponse = await reactorApi.get(`/properties/${propertyId}/extensions`, {
        params: {
          'page[size]': 100,
          'page[number]': pageNumber
        }
      });
      
      const extensions = extResponse.data.data || [];
      
      // Collect extensions - ALWAYS attempt to revise them to ensure they're ready for library
      // Even if they appear revised, we'll verify by attempting revision (it's idempotent)
      for (const ext of extensions) {
        const extId = ext.id;
        const extName = ext.attributes.name || ext.attributes.display_name;
        
        console.log(`\n[Library] ──────────────────────────────────────────────────────────`);
        console.log(`[Library] Processing Extension: ${extName}`);
        console.log(`[Library] ──────────────────────────────────────────────────────────`);
        console.log(`[Library] Extension ID: ${extId}`);
        console.log(`[Library] Current State:`);
        console.log(`[Library]   dirty: ${ext.attributes?.dirty}`);
        console.log(`[Library]   revision_number: ${ext.attributes?.revision_number}`);
        
        // Revise extension with polling (handles package processing internally)
        // The reviseExtensionWithPolling function will:
        // 1. PATCH to revise the extension
        // 2. Poll extension_package until status is 'succeeded'
        // 3. Return only when package processing is complete
        console.log(`[Library] Starting revision with package polling...`);
        
        try {
          const revised = await reviseResource('extensions', extId);
          
          // If we get here, revision succeeded and package processing completed
          allExtensions.push(extId);
          console.log(`[Library] ✓ Extension successfully revised and ready for library`);
          console.log(`[Library]   Extension ID: ${extId}`);
          console.log(`[Library]   Added to collection list`);
          
        } catch (reviseError: any) {
          // Revision failed - log error and skip this extension
          const errorDetail = reviseError.response?.data?.errors?.[0]?.detail || '';
          const errorCode = reviseError.response?.data?.errors?.[0]?.code || '';
          const responseStatus = reviseError.response?.status;
          
          console.error(`[Library]     ✗ Failed to revise extension ${extId}:`, reviseError.message);
          console.error(`[Library]     Response status: ${responseStatus}`);
          console.error(`[Library]     Error code: ${errorCode}`);
          console.error(`[Library]     Error detail: ${errorDetail}`);
          
          if (responseStatus === 404) {
            console.warn(`[Library]     Extension not found (404), skipping: ${extId}`);
          } else {
            console.error(`[Library]     Extension revision failed, skipping: ${extId}`);
          }
          
          extensionsNeedingRevision.push(extId);
        }
      }
      
      // Check if there are more pages
      const links = extResponse.data.links;
      hasMore = links && links.next;
      pageNumber++;
      
      if (extensions.length === 0) {
        hasMore = false;
      }
    }
    
    // Use original extension IDs (resources are revised immediately after creation)
    resources.extensions = allExtensions;
    console.log(`[Library]   ✓ Found ${resources.extensions.length} revised extensions (${extensionsNeedingRevision.length} without revisions)`);
    
    if (extensionsNeedingRevision.length > 0) {
      console.log(`[Library]   ⚠ Extensions without revisions: ${extensionsNeedingRevision.join(', ')}`);
    }
  } catch (error: any) {
    console.error('[Library]   ✗ Failed to fetch extensions:', error.message);
  }
  
  // Get data elements and their revisions (with pagination support)
  try {
    let pageNumber = 0;
    let hasMore = true;
    const allDataElementRevisions: string[] = [];
    const dataElementsWithoutRevisions: string[] = [];
    
    while (hasMore) {
      const deResponse = await reactorApi.get(`/properties/${propertyId}/data_elements`, {
        params: {
          'page[size]': 100,
          'page[number]': pageNumber
        }
      });
      
      const dataElements = deResponse.data.data || [];
      
      // Collect data elements that are already revised (resources are revised immediately after creation)
      for (const de of dataElements) {
        const deId = de.id;
        const deName = de.attributes.name;
        
        console.log(`[Library]   Processing data element: ${deName} (${deId})`);
        
        // Check if data element is revised (dirty should be false)
        const isDirty = de.attributes?.dirty;
        const revisionNumber = de.attributes?.revision_number || 0;
        
        if (isDirty === false || revisionNumber > 0) {
          // Data element is revised - use original ID (ID doesn't change after revision)
          allDataElementRevisions.push(deId);
          console.log(`[Library]     ✓ Data element is revised (revision_number: ${revisionNumber}, dirty: ${isDirty})`);
          console.log(`[Library]     ✓ Using data element ID: ${deId}`);
        } else {
          // Data element needs revision - try to revise it now
          console.log(`[Library]     ⚠ Data element needs revision (dirty: ${isDirty}), revising now...`);
          try {
            const revised = await reviseResource('data_elements', deId);
            allDataElementRevisions.push(deId); // Use same ID after revision
            console.log(`[Library]     ✓ Revised successfully, using data element ID: ${deId}`);
          } catch (reviseError: any) {
            dataElementsWithoutRevisions.push(deId);
            console.log(`[Library]     ✗ Failed to revise, skipping: ${deId}`);
          }
        }
      }
      
      // Check if there are more pages
      const links = deResponse.data.links;
      hasMore = links && links.next;
      pageNumber++;
      
      if (dataElements.length === 0) {
        hasMore = false;
      }
    }
    
    // Use original data element IDs (resources are revised immediately after creation)
    resources.dataElements = allDataElementRevisions;
    console.log(`[Library]   ✓ Found ${resources.dataElements.length} revised data elements (${dataElementsWithoutRevisions.length} without revisions)`);
    
    if (dataElementsWithoutRevisions.length > 0) {
      console.log(`[Library]   ⚠ Data elements without revisions: ${dataElementsWithoutRevisions.join(', ')}`);
    }
  } catch (error: any) {
    console.error('[Library]   ✗ Failed to fetch data elements:', error.message);
  }
  
  // Get rules and their revisions (with pagination support)
  try {
    let pageNumber = 0;
    let hasMore = true;
    const allRuleRevisions: string[] = [];
    const rulesWithoutRevisions: string[] = [];
    
    while (hasMore) {
      const rulesResponse = await reactorApi.get(`/properties/${propertyId}/rules`, {
        params: {
          'page[size]': 100,
          'page[number]': pageNumber
        }
      });
      
      const rules = rulesResponse.data.data || [];
      
      // Collect rules that are already revised (resources are revised immediately after creation)
      for (const rule of rules) {
        const ruleId = rule.id;
        const ruleName = rule.attributes.name;
        
        console.log(`[Library]   Processing rule: ${ruleName} (${ruleId})`);
        
        // Check if rule is revised (dirty should be false)
        const isDirty = rule.attributes?.dirty;
        const revisionNumber = rule.attributes?.revision_number || 0;
        
        if (isDirty === false || revisionNumber > 0) {
          // Rule is revised - use original ID (ID doesn't change after revision)
          allRuleRevisions.push(ruleId);
          console.log(`[Library]     ✓ Rule is revised (revision_number: ${revisionNumber}, dirty: ${isDirty})`);
          console.log(`[Library]     ✓ Using rule ID: ${ruleId}`);
        } else {
          // Rule needs revision - try to revise it now
          console.log(`[Library]     ⚠ Rule needs revision (dirty: ${isDirty}), revising now...`);
          try {
            const revised = await reviseResource('rules', ruleId);
            allRuleRevisions.push(ruleId); // Use same ID after revision
            console.log(`[Library]     ✓ Revised successfully, using rule ID: ${ruleId}`);
          } catch (reviseError: any) {
            rulesWithoutRevisions.push(ruleId);
            console.log(`[Library]     ✗ Failed to revise, skipping: ${ruleId}`);
          }
        }
      }
      
      // Check if there are more pages
      const links = rulesResponse.data.links;
      hasMore = links && links.next;
      pageNumber++;
      
      if (rules.length === 0) {
        hasMore = false;
      }
    }
    
    // Use original rule IDs (resources are revised immediately after creation)
    resources.rules = allRuleRevisions;
    console.log(`[Library]   ✓ Found ${resources.rules.length} revised rules (${rulesWithoutRevisions.length} without revisions)`);
    
    if (rulesWithoutRevisions.length > 0) {
      console.log(`[Library]   ⚠ Rules without revisions: ${rulesWithoutRevisions.join(', ')}`);
    }
  } catch (error: any) {
    console.error('[Library]   ✗ Failed to fetch rules:', error.message);
  }
  
  const totalResources = (resources.extensions?.length || 0) + 
                        (resources.dataElements?.length || 0) + 
                        (resources.rules?.length || 0);
  
  console.log('[Library] ✓ Resource collection complete');
  console.log(`[Library]   Total resources: ${totalResources} (${resources.extensions?.length || 0} extensions, ${resources.dataElements?.length || 0} data elements, ${resources.rules?.length || 0} rules)`);
  
  return resources;
};

/**
 * Alternative workflow: Create library, add all changed resources automatically, and build
 * This replicates the UI's "Add All Changed Resources" functionality
 * Use this instead of createAndBuildLibrary if you want automatic resource detection and revision
 */
export const createAndBuildLibraryWithChangedResources = async (
  propertyId: string,
  libraryName: string = 'Initial Library'
): Promise<{ 
  library: any; 
  build: any; 
  environment: any;
  resourceCounts: {
    extensions: number;
    dataElements: number;
    rules: number;
  };
}> => {
  console.log('\n=== Creating and Building Library (Add All Changed Resources) ===\n');
  
  try {
    // Step 1: Get development environment
    console.log('[Library] Step 1: Getting development environment...');
    const devEnvironment = await getDevelopmentEnvironment(propertyId);
    console.log();
    
    // Step 2: Create library
    console.log('[Library] Step 2: Creating library...');
    const library = await createLibrary(propertyId, libraryName);
    const libraryId = library.id;
    console.log();
    
    // Step 3: Add all changed resources (this handles revision automatically)
    console.log('[Library] Step 3: Adding all changed resources to library...');
    const changedResourcesResult = await addAllChangedResourcesToLibrary(propertyId, libraryId);
    console.log();
    
    // Step 4: Wait a moment for all resources to be properly saved
    console.log('[Library] Step 4: Waiting for resources to be saved...');
    await new Promise(resolve => setTimeout(resolve, 2000));
    console.log();
    
    // Step 5: Verify library has resources
    console.log('[Library] Step 5: Verifying library contents...');
    const verification = await verifyLibraryContents(libraryId);
    console.log();
    
    if (verification.empty) {
      const errorMsg = `Library is empty after adding changed resources. This may indicate all resources were already in a previous library or no resources were changed.`;
      console.warn(`[Library] ⚠ ${errorMsg}`);
      // Don't throw - this might be normal if no resources were changed
    }
    
    console.log(`[Library] ✓ Library verification:`);
    console.log(`[Library]   Extensions: ${verification.extensions}`);
    console.log(`[Library]   Data Elements: ${verification.dataElements}`);
    console.log(`[Library]   Rules: ${verification.rules}`);
    console.log();
    
    // Step 6: Assign environment to library
    console.log('[Library] Step 6: Assigning environment to library...');
    await assignEnvironmentToLibrary(libraryId, devEnvironment.id);
    console.log();
    
    // Step 7: Build library
    console.log('[Library] Step 7: Building library...');
    const build = await buildLibrary(libraryId);
    console.log();
    
    // Step 8: Wait for build to complete
    console.log('[Library] Step 8: Waiting for build to complete...');
    const completedBuild = await waitForBuildCompletion(libraryId, build.id);
    console.log();
    
    return {
      library,
      build: completedBuild,
      environment: devEnvironment,
      resourceCounts: {
        extensions: changedResourcesResult.extensions.added,
        dataElements: changedResourcesResult.dataElements.added,
        rules: changedResourcesResult.rules.added
      }
    };
    
  } catch (error: any) {
    console.error('[Library] ✗ Failed to create and build library:', error);
    throw error;
  }
};

/**
 * Complete workflow: Create library, add all resources, and build
 * Note: Consider using createAndBuildLibraryWithChangedResources() instead,
 * which replicates the UI's "Add All Changed Resources" functionality
 */
export const createAndBuildLibrary = async (
  propertyId: string,
  resourceIds: LibraryResourceIds,
  libraryName: string = 'Initial Library'
): Promise<{ 
  library: any; 
  build: any; 
  environment: any;
  resourceCounts: {
    extensions: number;
    dataElements: number;
    rules: number;
  };
}> => {
  console.log('\n=== Creating and Building Library ===\n');
  
  try {
    // Step 1: Get development environment
    console.log('[Library] Step 1: Getting development environment...');
    const devEnvironment = await getDevelopmentEnvironment(propertyId);
    console.log();
    
    // Step 2: Create library
    console.log('[Library] Step 2: Creating library...');
    const library = await createLibrary(propertyId, libraryName);
    const libraryId = library.id;
    console.log();
    
    // Step 3: Add extensions to library
    console.log('[Library] Step 3: Adding extensions to library...');
    let extensionResult = { added: 0, skipped: 0, skippedIds: [] as string[] };
    if (resourceIds.extensions && resourceIds.extensions.length > 0) {
      extensionResult = await addExtensionsToLibrary(libraryId, resourceIds.extensions);
      if (extensionResult.skipped > 0) {
        console.log(`[Library] ⚠ Warning: ${extensionResult.skipped} extension(s) were skipped because they need revision`);
        console.log(`[Library]   Skipped extension IDs: ${extensionResult.skippedIds.join(', ')}`);
      }
    } else {
      console.log('[Library] No extensions to add');
    }
    console.log();
    
    // Step 4: Add data elements to library
    console.log('[Library] Step 4: Adding data elements to library...');
    if (resourceIds.dataElements && resourceIds.dataElements.length > 0) {
      await addDataElementsToLibrary(libraryId, resourceIds.dataElements);
    } else {
      console.log('[Library] No data elements to add');
    }
    console.log();
    
    // Step 5: Add rules to library
    console.log('[Library] Step 5: Adding rules to library...');
    if (resourceIds.rules && resourceIds.rules.length > 0) {
      await addRulesToLibrary(libraryId, resourceIds.rules);
    } else {
      console.log('[Library] No rules to add');
    }
    console.log();
    
    // Step 5.5: Wait a moment for all resources to be properly saved
    console.log('[Library] Step 5.5: Waiting for resources to be saved...');
    await new Promise(resolve => setTimeout(resolve, 2000));
    console.log();
    
    // Step 5.6: Verify library has resources by actually fetching them
    console.log('[Library] Step 5.6: Verifying library contents...');
    const verification = await verifyLibraryContents(libraryId);
    console.log();
    
    if (verification.empty) {
      const errorMsg = `Library is empty after adding resources. Extensions: ${verification.extensions}, Data Elements: ${verification.dataElements}, Rules: ${verification.rules}. Check the API responses above for errors.`;
      console.error(`[Library] ✗ ${errorMsg}`);
      throw new Error(errorMsg);
    }
    
    console.log(`[Library] ✓ Library verification passed:`);
    console.log(`[Library]   Extensions: ${verification.extensions}`);
    console.log(`[Library]   Data Elements: ${verification.dataElements}`);
    console.log(`[Library]   Rules: ${verification.rules}`);
    console.log(`[Library]   Total Resources: ${verification.extensions + verification.dataElements + verification.rules}`);
    console.log();
    
    // Step 6: Assign environment to library
    console.log('[Library] Step 6: Assigning environment to library...');
    await assignEnvironmentToLibrary(libraryId, devEnvironment.id);
    console.log();
    
    // Step 7: Build library
    console.log('[Library] Step 7: Building library...');
    const build = await buildLibrary(libraryId);
    console.log();
    
    // Step 8: Wait for build completion
    console.log('[Library] Step 8: Waiting for build to complete...');
    const completedBuild = await waitForBuildCompletion(build.id);
    console.log();
    
    console.log('[Library] === Library Build Complete ===');
    console.log('[Library] Library ID:', libraryId);
    console.log('[Library] Build ID:', completedBuild.id);
    console.log('[Library] Build Status:', completedBuild.attributes.status);
    console.log('[Library] Environment:', devEnvironment.attributes.name);
    console.log('[Library] Resources in library:');
    console.log('[Library]   - Extensions:', verification.extensions);
    console.log('[Library]   - Data Elements:', verification.dataElements);
    console.log('[Library]   - Rules:', verification.rules);
    console.log();
    
    return {
      library: library,
      build: completedBuild,
      environment: devEnvironment,
      resourceCounts: {
        extensions: verification.extensions,
        dataElements: verification.dataElements,
        rules: verification.rules
      }
    };
    
  } catch (error: any) {
    console.error('[Library] ✗ Failed to create and build library:', error);
    throw error;
  }
}; 