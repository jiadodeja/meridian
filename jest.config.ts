import type { Config } from "jest";

const config: Config = {
  projects: [
    // API route tests — need Node environment for next/server (Request, Response, etc.)
    {
      displayName: "api",
      preset: "ts-jest",
      testEnvironment: "node",
      setupFilesAfterEnv: ["<rootDir>/jest.setup.ts"],
      moduleNameMapper: {
        "^@/(.*)$": "<rootDir>/$1",
      },
      testMatch: ["**/__tests__/api/**/*.[jt]s?(x)"],
      transform: {
        "^.+\\.(ts|tsx)$": [
          "ts-jest",
          {
            tsconfig: {
              jsx: "react-jsx",
            },
          },
        ],
      },
    },
    // React component tests — need jsdom environment for DOM APIs
    {
      displayName: "components",
      preset: "ts-jest",
      testEnvironment: "jsdom",
      setupFilesAfterEnv: ["<rootDir>/jest.setup.ts"],
      moduleNameMapper: {
        "^@/(.*)$": "<rootDir>/$1",
      },
      testMatch: ["**/__tests__/components/**/*.[jt]s?(x)"],
      transform: {
        "^.+\\.(ts|tsx)$": [
          "ts-jest",
          {
            tsconfig: {
              jsx: "react-jsx",
            },
          },
        ],
      },
    },
  ],
};

export default config;
