"use strict";

module.exports = {
  testEnvironment: "jsdom",
  testEnvironmentOptions: {
    url: "http://localhost/ztpTemplateMap-dev/",
  },
  testMatch: ["<rootDir>/tests/**/*.test.js"],
};
