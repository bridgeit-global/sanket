import { z } from 'zod';
import { normalizeIndianMobileDigits } from '@/lib/indian-mobile';
import { normalizeProjectGeoSelection } from '@/lib/projects/hierarchy-geo';

// Project form validation
export const projectFormSchema = z
  .object({
    name: z.string().min(1, 'Project name is required').max(255, 'Project name is too long'),
    ward: z.string().max(5000, 'Ward name is too long').optional(),
    wardGeoIds: z.array(z.string().uuid('Invalid ward')).optional(),
    boothNos: z.array(z.string().max(10)).optional(),
    wardGeoId: z.string().uuid('Invalid ward').optional().nullable(),
    boothNo: z.string().max(10).optional().nullable(),
    type: z.string().max(100, 'Type is too long').optional(),
    status: z.enum(['Concept', 'Proposal', 'In Progress', 'Completed']),
    department: z.string().max(255).optional().nullable(),
    category: z.string().max(255).optional().nullable(),
    taluka: z.string().max(255).optional().nullable(),
    village: z.string().max(255).optional().nullable(),
    estimatedCost: z.number().int().min(0).optional(),
    approvalStatus: z.enum(['Pending', 'Approved', 'Rejected']).optional(),
    nocRequired: z.boolean().optional(),
    nocStatus: z.enum(['NotRequired', 'Pending', 'Obtained', 'Rejected']).optional(),
    remarks: z.string().max(5000).optional().nullable(),
    physicalStatus: z.enum(['WNS', 'WIP', 'WC']).optional(),
    bhoomiPujanDone: z.boolean().optional(),
    bhoomiPujanDate: z.string().nullable().optional(),
    lokarpanDone: z.boolean().optional(),
    lokarpanDate: z.string().nullable().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.bhoomiPujanDone && !data.bhoomiPujanDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Bhoomi Pujan date is required when marked done',
        path: ['bhoomiPujanDate'],
      });
    }
    if (data.lokarpanDone && !data.lokarpanDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Lokarpan date is required when marked done',
        path: ['lokarpanDate'],
      });
    }
  })
  .transform((data) => {
    const geo = normalizeProjectGeoSelection(data);
    return {
      ...data,
      ...geo,
    };
  });

export type ProjectFormData = z.infer<typeof projectFormSchema>;

export const admFundRecordSchema = z.object({
  financialYear: z.string().min(1, 'Financial year is required').max(20),
  budget: z.number().int().min(0, 'Budget must be zero or positive'),
  batchLabel: z.string().max(50).optional(),
});

export type AdmFundRecordData = z.infer<typeof admFundRecordSchema>;

export const admFundingCategorySchema = z.object({
  name: z.string().trim().min(1, 'Fund type is required').max(255),
});

export type AdmFundingCategoryData = z.infer<typeof admFundingCategorySchema>;

export const admAmountUnitSchema = z.enum(['rupees', 'thousands', 'lakhs']);

export const admFundAllocationSchema = z.object({
  fundRecordId: z.string().uuid('Invalid fund record'),
  projectId: z.string().uuid('Project is required'),
  allocatedBudget: z.number().int().min(0, 'Budget must be zero or positive'),
  workCode: z.string().max(100).optional().nullable(),
  sortOrder: z.number().int().min(0).optional(),
  mlaRecommendationRef: z.string().max(255).optional().nullable(),
  technicalSanctionRef: z.string().max(255).optional().nullable(),
  technicalSanctionDate: z.string().nullable().optional(),
  technicalSanctionAmount: z.number().int().min(0).optional(),
  governmentFixedAmount: z.number().int().min(0).optional(),
});

export type AdmFundAllocationData = z.infer<typeof admFundAllocationSchema>;

export const admDocumentLinkSchema = z.object({
  registerEntryId: z.string().uuid('Inward register entry is required'),
  amountUnit: admAmountUnitSchema.optional(),
  kind: z.string().max(100).optional(),
  label: z.string().max(255).optional().nullable(),
});

export type AdmDocumentLinkData = z.infer<typeof admDocumentLinkSchema>;

export const admDemandLetterSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(500),
  letterDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be yyyy-MM-dd'),
});

export type AdmDemandLetterData = z.infer<typeof admDemandLetterSchema>;

export const admFundRequestLetterStatusSchema = z.enum([
  'pending',
  'linked',
  'sanctioned',
  'rejected',
]);

export const admFundRequestLetterSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(500),
  letterDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be yyyy-MM-dd'),
  status: admFundRequestLetterStatusSchema.default('pending'),
  fundRecordId: z.string().uuid().nullable().optional(),
  beneficiaryServiceId: z.string().uuid().nullable().optional(),
});

export const admFundRequestLetterUpdateSchema = z.object({
  status: admFundRequestLetterStatusSchema,
  fundRecordId: z.string().uuid().nullable(),
});

export type AdmFundRequestLetterData = z.infer<
  typeof admFundRequestLetterSchema
>;
export type AdmFundRequestLetterUpdateData = z.infer<
  typeof admFundRequestLetterUpdateSchema
>;

export const projectDocumentKindSchema = z.enum([
  'approval_pdf',
  'sanction_letter',
  'noc',
  'supporting',
  'request_letter',
]);

export type ProjectDocumentKindData = z.infer<typeof projectDocumentKindSchema>;

export const projectDocumentLinkSchema = z.object({
  registerEntryId: z.string().uuid('Inward register entry is required'),
  documentKind: projectDocumentKindSchema,
  versionGroupId: z.string().uuid().optional(),
});

export type ProjectDocumentLinkData = z.infer<typeof projectDocumentLinkSchema>;

export const REGISTER_ENTRY_FIELD_LIMITS = {
  fromTo: 500,
  subject: 1000,
  mode: 255,
  refNo: 255,
  officer: 255,
  assignedPerson: 255,
  assignedPhone: 20,
  remark: 500,
  cc: 10000,
} as const;

// Register entry form validation
export const registerEntryFormSchema = z.object({
  date: z.string().min(1, 'Date is required'),
  fromTo: z
    .string()
    .min(1, 'Sender/recipient is required')
    .max(
      REGISTER_ENTRY_FIELD_LIMITS.fromTo,
      `Maximum ${REGISTER_ENTRY_FIELD_LIMITS.fromTo} characters`,
    ),
  subject: z
    .string()
    .min(1, 'Subject is required')
    .max(
      REGISTER_ENTRY_FIELD_LIMITS.subject,
      `Maximum ${REGISTER_ENTRY_FIELD_LIMITS.subject} characters`,
    ),
  projectId: z.string().optional(),
  mode: z
    .string()
    .max(
      REGISTER_ENTRY_FIELD_LIMITS.mode,
      `Maximum ${REGISTER_ENTRY_FIELD_LIMITS.mode} characters`,
    )
    .optional(),
  refNo: z
    .string()
    .max(
      REGISTER_ENTRY_FIELD_LIMITS.refNo,
      `Maximum ${REGISTER_ENTRY_FIELD_LIMITS.refNo} characters`,
    )
    .optional(),
  officer: z
    .string()
    .max(
      REGISTER_ENTRY_FIELD_LIMITS.officer,
      `Maximum ${REGISTER_ENTRY_FIELD_LIMITS.officer} characters`,
    )
    .optional(),
  assignedPerson: z
    .string()
    .max(
      REGISTER_ENTRY_FIELD_LIMITS.assignedPerson,
      `Maximum ${REGISTER_ENTRY_FIELD_LIMITS.assignedPerson} characters`,
    )
    .optional(),
  assignedPhone: z
    .string()
    .max(
      REGISTER_ENTRY_FIELD_LIMITS.assignedPhone,
      `Maximum ${REGISTER_ENTRY_FIELD_LIMITS.assignedPhone} characters`,
    )
    .optional()
    .transform((value) => {
      const trimmed = value?.trim() ?? '';
      return trimmed ? normalizeIndianMobileDigits(trimmed) : undefined;
    })
    .refine((value) => value === undefined || /^\d{10}$/.test(value), {
      message: 'Enter a valid 10-digit Indian mobile number',
    }),
  remark: z
    .string()
    .max(
      REGISTER_ENTRY_FIELD_LIMITS.remark,
      `Maximum ${REGISTER_ENTRY_FIELD_LIMITS.remark} characters`,
    )
    .optional(),
});

export type RegisterEntryFormData = z.infer<typeof registerEntryFormSchema>;

// Daily programme form validation
export const dailyProgrammeFormSchema = z.object({
  date: z.string().min(1, 'Date is required'),
  startTime: z.string().min(1, 'Start time is required'),
  duration: z.string().optional(),
  title: z.string().min(1, 'Title is required').max(500, 'Title is too long'),
  location: z.string().min(1, 'Location is required').max(500, 'Location is too long'),
  remarks: z.string().max(1000, 'Remarks are too long').optional(),
});

export type DailyProgrammeFormData = z.infer<typeof dailyProgrammeFormSchema>;

// User form validation (for admin)
export const userFormSchema = z.object({
  userId: z
    .string()
    .min(3, 'User ID must be at least 3 characters')
    .max(50, 'User ID is too long')
    .regex(/^[a-zA-Z0-9_]+$/, 'User ID can only contain letters, numbers, and underscores'),
  password: z.string().min(6, 'Password must be at least 6 characters').max(100, 'Password is too long'),
  roleId: z.string().min(1, 'Role is required'),
});

export type UserFormData = z.infer<typeof userFormSchema>;

// Role form validation
export const roleFormSchema = z.object({
  name: z.string().min(1, 'Role name is required').max(100, 'Role name is too long'),
  description: z.string().max(500, 'Description is too long').optional(),
  permissions: z.record(z.string(), z.boolean()),
});

export type RoleFormData = z.infer<typeof roleFormSchema>;

// Helper function to validate form data and return errors
export function validateForm<T>(
  schema: z.ZodSchema<T>,
  data: unknown,
): { success: true; data: T } | { success: false; errors: Record<string, string> } {
  const result = schema.safeParse(data);

  if (result.success) {
    return { success: true, data: result.data };
  }

  const errors: Record<string, string> = {};
  for (const error of result.error.errors) {
    const path = error.path.join('.');
    if (!errors[path]) {
      errors[path] = error.message;
    }
  }

  return { success: false, errors };
}

// Custom hook for form validation
export function useFormValidation<T>(schema: z.ZodSchema<T>) {
  const validate = (data: unknown) => validateForm(schema, data);

  const validateField = (field: string, value: unknown, allData: Record<string, unknown>) => {
    const testData = { ...allData, [field]: value };
    const result = schema.safeParse(testData);

    if (result.success) {
      return null;
    }

    const fieldError = result.error.errors.find((e) => e.path.join('.') === field);
    return fieldError?.message || null;
  };

  return { validate, validateField };
}

