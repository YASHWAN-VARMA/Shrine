module.exports = {
  testEnvironment: 'node',
  setupFilesAfterEnv: ['<rootDir>/tests/setup.js'],
  testTimeout: 60000,
  collectCoverageFrom: ['src/**/*.js', '!src/scripts/**'],
  clearMocks: true,
};
