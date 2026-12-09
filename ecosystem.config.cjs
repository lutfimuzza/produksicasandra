module.exports = {
  apps: [
    {
      name: "produksicasandra-api",
      cwd: "/var/feddico/produksicasandra/backend",
      script: "/var/feddico/produksicasandra/backend/dist/src/server.js",
      env: {
        NODE_ENV: "production",
        PORT: "4101",
        HOST: "127.0.0.1",
      },
    },
    {
      name: "produksicasandra-web",
      cwd: "/var/feddico/produksicasandra/frontend",
      script: "/var/feddico/produksicasandra/frontend/node_modules/next/dist/bin/next",
      args: "start -H 127.0.0.1 -p 3210",
      env: {
        NODE_ENV: "production",
        PORT: "3210",
      },
    },
  ],
};
