const { createProxyMiddleware } = require('http-proxy-middleware');

module.exports = function(app) {
  // Proxy for authentication requests
  app.use(
    '/auth/token',
    createProxyMiddleware({
      target: 'https://ims-na1.adobelogin.com',
      changeOrigin: true,
      pathRewrite: {
        '^/auth/token': '/ims/token/v3'
      },
      onProxyReq: function(proxyReq, req, res) {
        // Convert JSON body to URL encoded form data
        if (req.body) {
          const bodyData = JSON.stringify(req.body);
          const contentType = proxyReq.getHeader('Content-Type');
          
          if (contentType === 'application/json') {
            const params = new URLSearchParams();
            const jsonData = JSON.parse(bodyData);
            
            Object.keys(jsonData).forEach(key => {
              params.append(key, jsonData[key]);
            });
            
            const formData = params.toString();
            
            proxyReq.setHeader('Content-Type', 'application/x-www-form-urlencoded');
            proxyReq.setHeader('Content-Length', formData.length);
            
            proxyReq.write(formData);
            proxyReq.end();
          }
        }
      }
    })
  );
  
  // Proxy for Adobe Reactor API requests
  app.use(
    '/reactor',
    createProxyMiddleware({
      target: 'https://reactor.adobe.io',
      changeOrigin: true,
      pathRewrite: {
        '^/reactor': ''
      },
      onProxyReq: function(proxyReq, req, res) {
        console.log('Proxying request to Reactor API:', req.method, req.path);
        console.log('Request headers:', req.headers);
      }
    })
  );
}; 