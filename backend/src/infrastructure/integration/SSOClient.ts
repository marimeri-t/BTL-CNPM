import { SSOProfile } from '../../modules/m1_account/AuthService';

export class SSOClient {
  async verifyOAuthToken(ssoToken: string): Promise<SSOProfile> {
    // TODO: Verify OAuth2/SAML token against VNU-HCM SSO Portal
    if (!ssoToken || ssoToken === 'invalid') {
      throw new Error('Invalid VNU-HCM SSO token');
    }
    return {
      email: 'student.sso@hcmut.edu.vn',
      fullName: 'VNU-HCM SSO Student',
      studentId: '2219999',
      phoneNumber: '0900000001',
    };
  }
}
