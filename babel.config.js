module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
    // WatermelonDB memakai decorator gaya lama (@field, @text, ...).
    // Plugin ini harus berjalan sebelum preset agar field model tidak tertimpa class property.
    plugins: [['@babel/plugin-proposal-decorators', { legacy: true }]],
  };
};
