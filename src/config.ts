// Repositories DevSherlock reads. Public repos only: the app never asks for Bitbucket credentials.
export interface RepoConfig {
  workspace: string;
  repo: string;
  /** Service name as used in incidents. */
  service: string;
}

export const REPOS: RepoConfig[] = [{ workspace: 'pratyush-devsherlock', repo: 'payments-service', service: 'payments-service' }];
