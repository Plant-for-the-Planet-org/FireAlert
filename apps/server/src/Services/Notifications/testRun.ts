import {type Prisma, type SiteAlert} from '@prisma/client';

// Fire tests (/admin/tests) put this key in GeoEvent.data. Creating the alert
// copies GeoEvent.data to SiteAlert.data, so every row of a test can be found.
export const TEST_RUN_KEY = 'testRunId';

/**
 * Limits a notification step to the rows of one fire test. The crons pass
 * nothing and handle every pending row.
 */
export interface TestCreateScope {
  /** SiteAlert ids for per-alert methods, SiteIncident ids for per-incident ones. */
  ids: string[];
  /** Only the alert methods of these users get a notification. */
  userIds: string[];
}

export const isTestAlert = (alert: {data: SiteAlert['data']}): boolean => {
  const data = alert.data as Prisma.JsonObject | null;
  return typeof data?.[TEST_RUN_KEY] === 'string';
};

/** Marks the message of a test fire, so nobody takes it for a real one. */
export function labelTestMessage<T extends {subject: string; message: string}>(
  alert: {data: SiteAlert['data']},
  alertMethod: string,
  text: T,
): T {
  if (!isTestAlert(alert)) return text;
  return {
    ...text,
    // SMS and WhatsApp have no subject.
    subject: text.subject && `[TEST] ${text.subject}`,
    message:
      alertMethod === 'email'
        ? `<p><strong>[TEST] This is a test. There is no real fire.</strong></p>${text.message}`
        : `[TEST] Not a real fire. ${text.message}`,
  };
}
