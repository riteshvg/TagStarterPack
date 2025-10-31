# Adobe Tag Generator

A utility built on top of the Adobe Reactor API to create a starter pack for setting up Adobe Tags in Adobe Data Collection. This tool helps you set up the property with basic components required for your implementation.

## Features

- Authenticate with Adobe I/O API
- Create new Adobe Tags properties
- Install and configure standard extensions
- Set up data elements and rules (coming soon)
- Build and deploy libraries (coming soon)

## Prerequisites

- Node.js (v14 or higher)
- Adobe I/O API credentials (Client ID and Client Secret)
- Adobe organization with access to Adobe Experience Platform

## Getting Started

1. Clone this repository
2. Install dependencies:
   ```
   npm install
   ```
3. Start the development server:
   ```
   npm start
   ```
4. Open your browser and navigate to `http://localhost:3000`

## Usage

1. **Authentication**: Enter your Adobe I/O API credentials (Client ID and Client Secret) to authenticate with the Adobe Reactor API.

2. **Create Property**: After authentication, create a new property by providing a name, company ID, and domains.

3. **Install Extensions**: Once the property is created, you can browse and install available extensions for your property.

## API Documentation

This application uses the Adobe Reactor API. For more information, see the [official documentation](https://experienceleague.adobe.com/en/docs/experience-platform/tags/api/overview).

## License

MIT
