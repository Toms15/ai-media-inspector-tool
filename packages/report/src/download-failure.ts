/** Why the image at an address was not downloaded, when the difference counts for a person. The JSON has these words. */
export type DownloadFailure =
  | 'not_found'
  /** By the site: it asks for a login, or does not want this visitor or so many visits. */
  | 'refused'
  /** Any other code but success. */
  | 'other_answer'
  | 'web_page'
  | 'not_an_image'
  | 'no_answer'
  | 'too_slow'
  | 'too_large'
  | 'too_many_redirects'
  | 'bad_redirect'
  | 'private_address'
  | 'certificate_expired'
  | 'certificate_other_site'
  /** Issued by nobody this computer trusts, or wrong in another way. */
  | 'certificate'
  | 'host_not_found'
  | 'connection'
  /** Not HTTP, or compressed in a way that cannot be read. */
  | 'bad_answer';
