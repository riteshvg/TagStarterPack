export interface Property {
  id: string;
  attributes: {
    name: string;
    domains: string[];
    platform: string;
    development: boolean;
    created_at?: string;
  };
  type: string;
}

export interface Extension {
  id: string;
  attributes: {
    name: string;
    display_name: string;
    version: string;
    description: string;
  };
  type: string;
}

export interface DataElement {
  id: string;
  attributes: {
    name: string;
    enabled: boolean;
    delegate_descriptor_id: string;
    settings: any;
  };
  type: string;
}

export interface Rule {
  id: string;
  attributes: {
    name: string;
    enabled: boolean;
  };
  type: string;
}

export interface RuleComponent {
  id: string;
  attributes: {
    name: string;
    delegate_descriptor_id: string;
    settings: any;
  };
  type: string;
}

export interface Library {
  id: string;
  attributes: {
    name: string;
    state: string;
  };
  type: string;
}

export interface Build {
  id: string;
  attributes: {
    status: string;
  };
  type: string;
} 