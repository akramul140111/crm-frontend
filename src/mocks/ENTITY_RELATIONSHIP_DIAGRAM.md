# Entity Relationship Diagram

> Mock data only. Generated from `schemas/entity-schemas.json` by `scripts/generate-mock-data.mjs`.

Legend (Mermaid crow's foot): `||--o{` required one-to-many, `|o--o{` optional one-to-many, `||--o|` one-to-one, `}o--o{` many-to-many through an id array. Edge labels are the child's foreign-key field. Polymorphic links (`*Type` + `*Id`) are listed in DATA_RELATIONSHIPS.md section 4 rather than drawn.

## Core overview

```mermaid
erDiagram
    RESELLER |o--o{ SUBSCRIPTION_PLAN : "resellerId"
    RESELLER |o--o{ TENANT : "resellerId"
    SUBSCRIPTION_PLAN ||--o{ TENANT : "currentPlanId"
    SUBSCRIPTION_PLAN |o--o{ TENANT : "downgradedFromPlanId"
    ROLE |o--o{ ROLE : "clonedFromRoleId"
    RESELLER |o--o{ USER : "resellerId"
    ROLE ||--o{ USER : "roleId"
    TEAM |o--o{ USER : "primaryTeamId"
    USER |o--o{ USER : "managerUserId"
    TEAM |o--o{ TEAM : "parentTeamId"
    USER ||--o{ TEAM : "managerUserId"
    RESELLER |o--o{ PIPELINE : "resellerId"
    PIPELINE |o--o{ PIPELINE : "templateSourceId"
    PIPELINE ||--o{ PIPELINE_STAGE : "pipelineId"
    USER ||--o{ REFERRAL_PARTNER : "assignedUserId"
    CONTACT |o--o{ CONTACT : "mergedIntoContactId"
    CONTACT ||--o{ LEAD : "contactId"
    CONTACT }o--o{ LEAD : "coContactIds"
    REFERRAL_PARTNER |o--o{ LEAD : "referralPartnerId"
    USER ||--o{ LEAD : "primaryAgentUserId"
    TEAM ||--o{ LEAD : "teamId"
    PIPELINE ||--o{ LEAD : "pipelineId"
    PIPELINE_STAGE ||--o{ LEAD : "stageId"
    MORTGAGE_LOAN |o--o{ LEAD : "convertedLoanId"
    BUYER |o--o{ LEAD : "convertedBuyerId"
    SELLER |o--o{ LEAD : "convertedSellerId"
    LEAD |o--o{ LEAD : "mergedIntoLeadId"
    LEAD ||--o| MORTGAGE_LOAN : "leadId"
    CONTACT ||--o{ MORTGAGE_LOAN : "contactId"
    BORROWER ||--o| MORTGAGE_LOAN : "primaryBorrowerId"
    CO_BORROWER }o--o{ MORTGAGE_LOAN : "coBorrowerIds"
    USER ||--o{ MORTGAGE_LOAN : "loanOfficerId"
    USER |o--o{ MORTGAGE_LOAN : "processorId"
    USER |o--o{ MORTGAGE_LOAN : "underwriterId"
    TEAM ||--o{ MORTGAGE_LOAN : "teamId"
    REFERRAL_PARTNER |o--o{ MORTGAGE_LOAN : "referralPartnerId"
    PIPELINE ||--o{ MORTGAGE_LOAN : "pipelineId"
    PIPELINE_STAGE ||--o{ MORTGAGE_LOAN : "pipelineStageId"
    PROPERTY |o--o{ MORTGAGE_LOAN : "propertyId"
    TRANSACTION |o--o{ MORTGAGE_LOAN : "transactionId"
    LENDER |o--o{ MORTGAGE_LOAN : "assignedLenderId"
    MORTGAGE_LOAN ||--o| BORROWER : "loanId"
    CONTACT ||--o{ BORROWER : "contactId"
    MORTGAGE_LOAN ||--o{ CO_BORROWER : "loanId"
    BORROWER ||--o{ CO_BORROWER : "primaryBorrowerId"
    CONTACT ||--o{ CO_BORROWER : "contactId"
    MORTGAGE_LOAN ||--o{ LENDER_MATCH : "loanId"
    LENDER ||--o{ LENDER_MATCH : "lenderId"
    SELLER |o--o{ PROPERTY : "ownerSellerId"
    LEAD ||--o| BUYER : "leadId"
    CONTACT ||--o{ BUYER : "contactId"
    USER ||--o{ BUYER : "agentUserId"
    MORTGAGE_LOAN |o--o{ BUYER : "mortgageLoanId"
    LEAD ||--o| SELLER : "leadId"
    CONTACT ||--o{ SELLER : "contactId"
    USER ||--o{ SELLER : "agentUserId"
    PROPERTY ||--o| SELLER : "propertyId"
    PROPERTY_LISTING ||--o| SELLER : "listingId"
    PROPERTY ||--o{ OFFER : "propertyId"
    PROPERTY_LISTING ||--o{ OFFER : "listingId"
    BUYER |o--o{ OFFER : "buyerId"
    SELLER |o--o{ OFFER : "sellerId"
    USER |o--o{ OFFER : "buyerAgentUserId"
    USER |o--o{ OFFER : "listingAgentUserId"
    MORTGAGE_LOAN |o--o{ OFFER : "mortgageLoanId"
    LEAD ||--o| TRANSACTION : "leadId"
    OFFER ||--o| TRANSACTION : "offerId"
    PROPERTY ||--o{ TRANSACTION : "propertyId"
    PROPERTY_LISTING ||--o{ TRANSACTION : "listingId"
    BUYER |o--o{ TRANSACTION : "buyerId"
    SELLER |o--o{ TRANSACTION : "sellerId"
    USER ||--o{ TRANSACTION : "agentUserId"
    USER |o--o{ TRANSACTION : "coordinatorUserId"
    PIPELINE_STAGE ||--o{ TRANSACTION : "stageId"
    MORTGAGE_LOAN |o--o{ TRANSACTION : "mortgageLoanId"
    REFERRAL_PARTNER |o--o{ TRANSACTION : "referralPartnerId"
    PROPERTY ||--o| PROPERTY_LISTING : "propertyId"
    SELLER |o--o{ PROPERTY_LISTING : "sellerId"
    USER |o--o{ PROPERTY_LISTING : "listingAgentUserId"
    CONTACT ||--o{ CONSENT_RECORD : "contactId"
    LEAD |o--o{ CONSENT_RECORD : "leadId"
    CONSENT_RECORD |o--o{ CONSENT_RECORD : "supersedesConsentId"
    REFERRAL_PARTNER |o--o{ CONSENT_RECORD : "grantedToPartnerId"
    CONTACT ||--o{ COMMUNICATION : "contactId"
    LEAD |o--o{ COMMUNICATION : "leadId"
    MORTGAGE_LOAN |o--o{ COMMUNICATION : "loanId"
    TRANSACTION |o--o{ COMMUNICATION : "transactionId"
    USER |o--o{ COMMUNICATION : "userId"
    CONSENT_RECORD |o--o{ COMMUNICATION : "consentRecordId"
    USER |o--o{ TASK : "assignedUserId"
    TEAM |o--o{ TASK : "assignedTeamId"
    SUBSCRIPTION_PLAN ||--o{ SUBSCRIPTION : "planId"
    RESELLER |o--o{ SUBSCRIPTION : "resellerId"
    SUBSCRIPTION |o--o{ SUBSCRIPTION : "previousSubscriptionId"
    SUBSCRIPTION ||--o{ INVOICE : "subscriptionId"
    RESELLER |o--o{ INVOICE : "resellerId"
```

## Platform Administration

```mermaid
erDiagram
    USER ||--o{ MODULE : "updatedByUserId"
    USER ||--o{ PLATFORM_SETTING : "updatedByUserId"
    SYSTEM_JOB {
        string id PK
    }
    USER ||--o{ WEBHOOK : "createdByUserId"
    TEAM |o--o{ CALL_ROUTING_RULE : "teamId"
    USER |o--o{ CALL_ROUTING_RULE : "escalateToUserId"
    USER ||--o{ CALL_ROUTING_RULE : "updatedByUserId"
```

## White Label / Reseller

```mermaid
erDiagram
    USER ||--o{ RESELLER : "provisionedByUserId"
    RESELLER ||--o{ WHITE_LABEL_CONFIGURATION : "resellerId"
    USER ||--o{ WHITE_LABEL_CONFIGURATION : "updatedByUserId"
    RESELLER ||--o{ DOMAIN_SETTING : "resellerId"
    RESELLER |o--o{ SENDER_IDENTITY : "resellerId"
    RESELLER ||--o{ RESELLER_PAYMENT_GATEWAY : "resellerId"
```

## Tenant Management

```mermaid
erDiagram
    RESELLER |o--o{ SUBSCRIPTION_PLAN : "resellerId"
    MODULE }o--o{ SUBSCRIPTION_PLAN : "includedModuleIds"
    RESELLER |o--o{ TENANT : "resellerId"
    SUBSCRIPTION_PLAN ||--o{ TENANT : "currentPlanId"
    SUBSCRIPTION_PLAN |o--o{ TENANT : "downgradedFromPlanId"
    USER ||--o{ TENANT : "provisionedByUserId"
    USER ||--o{ TENANT_SETTING : "updatedByUserId"
    MODULE ||--o{ TENANT_MODULE_ACTIVATION : "moduleId"
    USER ||--o{ TENANT_MODULE_ACTIVATION : "activatedByUserId"
    USER ||--o{ TENANT_ONBOARDING : "ownerUserId"
```

## Users, Roles & Permissions

```mermaid
erDiagram
    USER ||--o{ IP_ACCESS_RULE : "createdByUserId"
    PERMISSION {
        string id PK
    }
    ROLE ||--o{ ROLE_PERMISSION : "roleId"
    PERMISSION ||--o{ ROLE_PERMISSION : "permissionId"
    ROLE |o--o{ ROLE : "clonedFromRoleId"
    RESELLER |o--o{ USER : "resellerId"
    ROLE ||--o{ USER : "roleId"
    TEAM |o--o{ USER : "primaryTeamId"
    USER |o--o{ USER : "managerUserId"
    TEAM |o--o{ TEAM : "parentTeamId"
    USER ||--o{ TEAM : "managerUserId"
    USER ||--o{ TEAM_MEMBERSHIP : "userId"
    TEAM ||--o{ TEAM_MEMBERSHIP : "teamId"
    USER }o--o{ SEAT_ALLOCATION : "assignedUserIds"
    USER ||--o{ USER_SESSION : "userId"
    TRUSTED_DEVICE |o--o{ USER_SESSION : "trustedDeviceId"
    USER ||--o{ IMPERSONATION_SESSION : "adminUserId"
    USER ||--o{ IMPERSONATION_SESSION : "targetUserId"
    TENANT ||--o{ IMPERSONATION_SESSION : "targetTenantId"
    SUPPORT_TICKET |o--o{ IMPERSONATION_SESSION : "supportTicketId"
```

## Pipeline & Workflow

```mermaid
erDiagram
    RESELLER |o--o{ PIPELINE : "resellerId"
    PIPELINE |o--o{ PIPELINE : "templateSourceId"
    USER ||--o{ PIPELINE : "createdByUserId"
    USER |o--o{ PIPELINE : "lockedByUserId"
    PIPELINE ||--o{ PIPELINE_STAGE : "pipelineId"
    LEAD ||--o{ STAGE_HISTORY : "leadId"
    PIPELINE ||--o{ STAGE_HISTORY : "pipelineId"
    PIPELINE_STAGE |o--o{ STAGE_HISTORY : "fromStageId"
    PIPELINE_STAGE ||--o{ STAGE_HISTORY : "toStageId"
    USER |o--o{ STAGE_HISTORY : "changedByUserId"
    PIPELINE ||--o{ PIPELINE_STAGE_TASK : "pipelineId"
    PIPELINE_STAGE ||--o{ PIPELINE_STAGE_TASK : "stageId"
    TASK_TYPE ||--o{ PIPELINE_STAGE_TASK : "taskTypeId"
    ROLE ||--o{ PIPELINE_STAGE_TASK : "assigneeRoleId"
    PIPELINE ||--o{ PIPELINE_VERSION : "pipelineId"
    USER ||--o{ PIPELINE_VERSION : "changedByUserId"
    PIPELINE |o--o{ WORKFLOW_AUTOMATION : "pipelineId"
    PIPELINE_STAGE |o--o{ WORKFLOW_AUTOMATION : "stageId"
    USER ||--o{ WORKFLOW_AUTOMATION : "createdByUserId"
    WORKFLOW_AUTOMATION ||--o{ WORKFLOW_EXECUTION_LOG : "automationId"
    WORKFLOW_AUTOMATION ||--o{ ESCALATION : "automationId"
    USER ||--o{ ESCALATION : "escalatedToUserId"
    PIPELINE |o--o{ CUSTOM_FIELD_DEFINITION : "pipelineId"
    USER ||--o{ CUSTOM_FIELD_DEFINITION : "createdByUserId"
    CUSTOM_FIELD_DEFINITION ||--o{ CUSTOM_FIELD_VALUE : "definitionId"
```

## Broker & Referral Partners

```mermaid
erDiagram
    USER ||--o{ REFERRAL_PARTNER : "assignedUserId"
    USER ||--o{ REFERRAL_PARTNER : "createdByUserId"
    LEAD ||--o{ OUTBOUND_REFERRAL : "leadId"
    USER ||--o{ OUTBOUND_REFERRAL : "fromUserId"
    REFERRAL_PARTNER ||--o{ OUTBOUND_REFERRAL : "partnerId"
    REFERRAL_PARTNER ||--o{ REFERRAL_FEE : "partnerId"
    MORTGAGE_LOAN |o--o{ REFERRAL_FEE : "loanId"
    TRANSACTION |o--o{ REFERRAL_FEE : "transactionId"
    USER ||--o{ REFERRAL_FEE : "triggeredByUserId"
    REFERRAL_PARTNER ||--o{ PARTNER_ACTIVITY_LOG : "partnerId"
    LEAD |o--o{ PARTNER_ACTIVITY_LOG : "leadId"
    USER |o--o{ PARTNER_ACTIVITY_LOG : "actorUserId"
```

## Lead Management

```mermaid
erDiagram
    INTEGRATION |o--o{ LEAD_SOURCE : "integrationId"
    CONTACT |o--o{ CONTACT : "mergedIntoContactId"
    CONTACT ||--o{ LEAD : "contactId"
    CONTACT }o--o{ LEAD : "coContactIds"
    LEAD_SOURCE ||--o{ LEAD : "sourceId"
    REFERRAL_PARTNER |o--o{ LEAD : "referralPartnerId"
    MARKETING_CAMPAIGN |o--o{ LEAD : "campaignId"
    USER ||--o{ LEAD : "primaryAgentUserId"
    TEAM ||--o{ LEAD : "teamId"
    PIPELINE ||--o{ LEAD : "pipelineId"
    PIPELINE_STAGE ||--o{ LEAD : "stageId"
    MORTGAGE_LOAN |o--o{ LEAD : "convertedLoanId"
    BUYER |o--o{ LEAD : "convertedBuyerId"
    SELLER |o--o{ LEAD : "convertedSellerId"
    LEAD |o--o{ LEAD : "mergedIntoLeadId"
    LEAD ||--o{ LEAD_COLLABORATOR : "leadId"
    USER ||--o{ LEAD_COLLABORATOR : "userId"
    USER ||--o{ LEAD_COLLABORATOR : "addedByUserId"
    LEAD_TAG {
        string id PK
    }
    LEAD ||--o{ LEAD_TAG_ASSIGNMENT : "leadId"
    LEAD_TAG ||--o{ LEAD_TAG_ASSIGNMENT : "tagId"
    TEAM |o--o{ LEAD_ROUTING_RULE : "teamId"
    USER }o--o{ LEAD_ROUTING_RULE : "memberUserIds"
    USER ||--o{ LEAD_ROUTING_RULE : "createdByUserId"
    LEAD ||--o{ LEAD_ASSIGNMENT : "leadId"
    USER |o--o{ LEAD_ASSIGNMENT : "fromUserId"
    USER ||--o{ LEAD_ASSIGNMENT : "toUserId"
    LEAD_ROUTING_RULE |o--o{ LEAD_ASSIGNMENT : "routingRuleId"
    USER |o--o{ LEAD_ASSIGNMENT : "assignedByUserId"
    LEAD ||--o| LEAD_SCORE : "leadId"
    LEAD ||--o{ DUPLICATE_LEAD_MATCH : "leadId"
    LEAD ||--o{ DUPLICATE_LEAD_MATCH : "matchedLeadId"
    LEAD |o--o{ DUPLICATE_LEAD_MATCH : "survivingLeadId"
    USER |o--o{ DUPLICATE_LEAD_MATCH : "resolvedByUserId"
    LEAD ||--o{ DATA_QUALITY_FLAG : "leadId"
    CONTACT ||--o{ DATA_QUALITY_FLAG : "contactId"
    USER |o--o{ DATA_QUALITY_FLAG : "resolvedByUserId"
    LEAD ||--o{ LEAD_ACTIVITY : "leadId"
    USER |o--o{ LEAD_ACTIVITY : "actorUserId"
```

## Lender Management

```mermaid
erDiagram
    USER ||--o{ LENDER : "updatedByUserId"
    LENDER ||--o{ LENDER_PRODUCT : "lenderId"
    MORTGAGE_LOAN ||--o{ LENDER_MATCH : "loanId"
    LENDER ||--o{ LENDER_MATCH : "lenderId"
    LENDER_PRODUCT ||--o{ LENDER_MATCH : "lenderProductId"
    USER |o--o{ LENDER_MATCH : "assignedByUserId"
    MORTGAGE_LOAN ||--o{ LENDER_SUBMISSION : "loanId"
    LENDER ||--o{ LENDER_SUBMISSION : "lenderId"
    USER ||--o{ LENDER_SUBMISSION : "submittedByUserId"
    LENDER ||--o| LENDER_PERFORMANCE_SCORE : "lenderId"
    AI_EXECUTION_LOG ||--o{ LENDER_PERFORMANCE_SCORE : "aiExecutionLogId"
    LENDER ||--o{ LENDER_AE_CONTACT : "lenderId"
    LENDER ||--o{ LENDER_GUIDELINE : "lenderId"
    USER ||--o{ LENDER_GUIDELINE : "uploadedByUserId"
    USER ||--o{ LENDER_FILTER_PRESET : "userId"
```

## Loan Processing

```mermaid
erDiagram
    MORTGAGE_LOAN ||--o{ LOAN_DOCUMENT : "loanId"
    LOAN_DOCUMENT |o--o{ LOAN_DOCUMENT : "previousVersionId"
    USER ||--o{ LOAN_DOCUMENT : "requestedByUserId"
    USER |o--o{ LOAN_DOCUMENT : "reviewedByUserId"
    LOAN_DOCUMENT ||--o| DOCUMENT_EXTRACTION : "documentId"
    MORTGAGE_LOAN ||--o{ DOCUMENT_EXTRACTION : "loanId"
    USER |o--o{ DOCUMENT_EXTRACTION : "reviewedByUserId"
    AI_EXECUTION_LOG ||--o{ DOCUMENT_EXTRACTION : "aiExecutionLogId"
    MORTGAGE_LOAN ||--o| PROCESSING_CHECKLIST : "loanId"
    AI_EXECUTION_LOG ||--o{ PROCESSING_CHECKLIST : "aiExecutionLogId"
    USER |o--o{ PROCESSING_CHECKLIST : "overriddenByUserId"
    PROCESSING_CHECKLIST ||--o{ CHECKLIST_ITEM : "checklistId"
    MORTGAGE_LOAN ||--o{ CHECKLIST_ITEM : "loanId"
    LOAN_DOCUMENT |o--o{ CHECKLIST_ITEM : "documentId"
    USER |o--o{ CHECKLIST_ITEM : "addedByUserId"
    MORTGAGE_LOAN ||--o{ LOAN_CONDITION : "loanId"
    AUS_FINDING |o--o{ LOAN_CONDITION : "ausFindingId"
    LOAN_DOCUMENT |o--o{ LOAN_CONDITION : "documentId"
    USER ||--o{ LOAN_CONDITION : "ownerUserId"
    TASK ||--o| LOAN_CONDITION : "taskId"
    USER ||--o{ LOAN_CONDITION : "createdByUserId"
    USER |o--o{ LOAN_CONDITION : "clearedByUserId"
```

## Underwriting

```mermaid
erDiagram
    MORTGAGE_LOAN ||--o{ AUS_FINDING : "loanId"
    LOAN_DOCUMENT |o--o{ AUS_FINDING : "documentId"
    USER ||--o{ AUS_FINDING : "enteredByUserId"
    MORTGAGE_LOAN ||--o{ UNDERWRITING_REVIEW : "loanId"
    USER |o--o{ UNDERWRITING_REVIEW : "underwriterUserId"
    LENDER |o--o{ UNDERWRITING_REVIEW : "lenderId"
    AI_EXECUTION_LOG |o--o{ UNDERWRITING_REVIEW : "aiExecutionLogId"
    MORTGAGE_LOAN ||--o{ LOS_DECISION : "loanId"
    USER ||--o{ LOS_DECISION : "enteredByUserId"
    MORTGAGE_LOAN ||--o{ VERIFICATION_REPORT : "loanId"
    BORROWER ||--o{ VERIFICATION_REPORT : "borrowerId"
    USER ||--o{ VERIFICATION_REPORT : "importedByUserId"
    LOAN_DOCUMENT |o--o{ VERIFICATION_REPORT : "documentId"
    MORTGAGE_LOAN ||--o{ FRAUD_REPORT : "loanId"
    LOAN_DOCUMENT |o--o{ FRAUD_REPORT : "documentId"
    USER ||--o{ FRAUD_REPORT : "uploadedByUserId"
    TASK |o--o{ FRAUD_REPORT : "triggeredTaskId"
    MORTGAGE_LOAN ||--o{ OFAC_SCREENING : "loanId"
    USER ||--o{ OFAC_SCREENING : "checkedByUserId"
    MORTGAGE_LOAN ||--o{ AML_KYC_CHECK : "loanId"
    BORROWER ||--o{ AML_KYC_CHECK : "borrowerId"
    USER ||--o{ AML_KYC_CHECK : "reviewedByUserId"
    MORTGAGE_LOAN ||--o{ RISK_FLAG : "loanId"
    USER |o--o{ RISK_FLAG : "resolvedByUserId"
    MORTGAGE_LOAN ||--o| FINANCIAL_ASSESSMENT : "loanId"
    AI_EXECUTION_LOG ||--o{ FINANCIAL_ASSESSMENT : "aiExecutionLogId"
```

## Mortgage CRM

```mermaid
erDiagram
    LEAD ||--o| MORTGAGE_LOAN : "leadId"
    CONTACT ||--o{ MORTGAGE_LOAN : "contactId"
    BORROWER ||--o| MORTGAGE_LOAN : "primaryBorrowerId"
    CO_BORROWER }o--o{ MORTGAGE_LOAN : "coBorrowerIds"
    USER ||--o{ MORTGAGE_LOAN : "loanOfficerId"
    USER |o--o{ MORTGAGE_LOAN : "processorId"
    USER |o--o{ MORTGAGE_LOAN : "underwriterId"
    TEAM ||--o{ MORTGAGE_LOAN : "teamId"
    REFERRAL_PARTNER |o--o{ MORTGAGE_LOAN : "referralPartnerId"
    PIPELINE ||--o{ MORTGAGE_LOAN : "pipelineId"
    PIPELINE_STAGE ||--o{ MORTGAGE_LOAN : "pipelineStageId"
    PROPERTY |o--o{ MORTGAGE_LOAN : "propertyId"
    TRANSACTION |o--o{ MORTGAGE_LOAN : "transactionId"
    LENDER |o--o{ MORTGAGE_LOAN : "assignedLenderId"
    LENDER_PRODUCT |o--o{ MORTGAGE_LOAN : "assignedLenderProductId"
    MORTGAGE_LOAN ||--o| BORROWER : "loanId"
    CONTACT ||--o{ BORROWER : "contactId"
    MORTGAGE_LOAN ||--o{ CO_BORROWER : "loanId"
    BORROWER ||--o{ CO_BORROWER : "primaryBorrowerId"
    CONTACT ||--o{ CO_BORROWER : "contactId"
    MORTGAGE_LOAN ||--o{ LOAN_MILESTONE : "loanId"
    USER |o--o{ LOAN_MILESTONE : "completedByUserId"
    USER ||--o| LOAN_OFFICER_PROFILE : "userId"
    MORTGAGE_LOAN ||--o{ LOAN_SCENARIO : "loanId"
    USER ||--o{ LOAN_SCENARIO : "createdByUserId"
    MORTGAGE_LOAN ||--o{ RETENTION_SCHEDULE : "loanId"
    TASK ||--o| RETENTION_SCHEDULE : "taskId"
    LEAD |o--o{ RETENTION_SCHEDULE : "resultingLeadId"
    USER ||--o{ RETENTION_SCHEDULE : "ownerUserId"
```

## Realtor CRM

```mermaid
erDiagram
    USER ||--o| AGENT_PROFILE : "userId"
    LEAD ||--o| BUYER : "leadId"
    CONTACT ||--o{ BUYER : "contactId"
    USER ||--o{ BUYER : "agentUserId"
    MORTGAGE_LOAN |o--o{ BUYER : "mortgageLoanId"
    LEAD ||--o| SELLER : "leadId"
    CONTACT ||--o{ SELLER : "contactId"
    USER ||--o{ SELLER : "agentUserId"
    PROPERTY ||--o| SELLER : "propertyId"
    PROPERTY_LISTING ||--o| SELLER : "listingId"
    BUYER |o--o{ CO_CLIENT : "buyerId"
    SELLER |o--o{ CO_CLIENT : "sellerId"
    CONTACT ||--o{ CO_CLIENT : "contactId"
    VENDOR {
        string id PK
    }
    VENDOR ||--o{ VENDOR_REFERRAL : "vendorId"
    TRANSACTION |o--o{ VENDOR_REFERRAL : "transactionId"
    BUYER |o--o{ VENDOR_REFERRAL : "buyerId"
    SELLER |o--o{ VENDOR_REFERRAL : "sellerId"
    USER ||--o{ VENDOR_REFERRAL : "referredByUserId"
    VENDOR }o--o{ VENDOR_LIST : "vendorIds"
    USER ||--o{ VENDOR_LIST : "createdByUserId"
    PROPERTY ||--o{ OPEN_HOUSE_EVENT : "propertyId"
    PROPERTY_LISTING ||--o{ OPEN_HOUSE_EVENT : "listingId"
    USER ||--o{ OPEN_HOUSE_EVENT : "hostUserId"
    MARKETING_CAMPAIGN |o--o{ OPEN_HOUSE_EVENT : "marketingCampaignId"
    COMMUNICATION_TEMPLATE |o--o{ OPEN_HOUSE_EVENT : "followUpTemplateId"
    OPEN_HOUSE_EVENT ||--o{ OPEN_HOUSE_SIGNIN : "openHouseId"
    CONTACT |o--o{ OPEN_HOUSE_SIGNIN : "contactId"
    LEAD |o--o{ OPEN_HOUSE_SIGNIN : "leadId"
```

## Property Management

```mermaid
erDiagram
    SELLER |o--o{ PROPERTY : "ownerSellerId"
    PROPERTY ||--o{ PROPERTY_INQUIRY : "propertyId"
    PROPERTY_LISTING ||--o{ PROPERTY_INQUIRY : "listingId"
    LEAD |o--o{ PROPERTY_INQUIRY : "leadId"
    BUYER |o--o{ PROPERTY_INQUIRY : "buyerId"
    CONTACT |o--o{ PROPERTY_INQUIRY : "contactId"
    USER ||--o{ PROPERTY_INQUIRY : "assignedUserId"
    PROPERTY ||--o{ PROPERTY_SHOWING : "propertyId"
    PROPERTY_LISTING ||--o{ PROPERTY_SHOWING : "listingId"
    BUYER |o--o{ PROPERTY_SHOWING : "buyerId"
    LEAD |o--o{ PROPERTY_SHOWING : "leadId"
    CONTACT |o--o{ PROPERTY_SHOWING : "contactId"
    USER ||--o{ PROPERTY_SHOWING : "showingAgentUserId"
    PROPERTY_SHOWING |o--o{ PROPERTY_SHOWING : "rescheduledFromShowingId"
    PROPERTY_SHOWING ||--o| SHOWING_FEEDBACK : "showingId"
    PROPERTY ||--o{ SHOWING_FEEDBACK : "propertyId"
    PROPERTY_LISTING ||--o{ SHOWING_FEEDBACK : "listingId"
    BUYER |o--o{ SHOWING_FEEDBACK : "buyerId"
    BUYER ||--o{ SAVED_PROPERTY : "buyerId"
    PROPERTY ||--o{ SAVED_PROPERTY : "propertyId"
    BUYER ||--o{ SAVED_SEARCH : "buyerId"
    BUYER |o--o{ PROPERTY_INTERACTION : "buyerId"
    CONTACT ||--o{ PROPERTY_INTERACTION : "contactId"
    PROPERTY ||--o{ PROPERTY_INTERACTION : "propertyId"
    PROPERTY ||--o| PROPERTY_LISTING : "propertyId"
    SELLER |o--o{ PROPERTY_LISTING : "sellerId"
    USER |o--o{ PROPERTY_LISTING : "listingAgentUserId"
```

## Offers & Transactions

```mermaid
erDiagram
    PROPERTY ||--o{ OFFER : "propertyId"
    PROPERTY_LISTING ||--o{ OFFER : "listingId"
    BUYER |o--o{ OFFER : "buyerId"
    SELLER |o--o{ OFFER : "sellerId"
    USER |o--o{ OFFER : "buyerAgentUserId"
    USER |o--o{ OFFER : "listingAgentUserId"
    USER ||--o{ OFFER : "preparedByUserId"
    MORTGAGE_LOAN |o--o{ OFFER : "mortgageLoanId"
    OFFER ||--o{ COUNTEROFFER : "offerId"
    LEAD ||--o| TRANSACTION : "leadId"
    OFFER ||--o| TRANSACTION : "offerId"
    PROPERTY ||--o{ TRANSACTION : "propertyId"
    PROPERTY_LISTING ||--o{ TRANSACTION : "listingId"
    BUYER |o--o{ TRANSACTION : "buyerId"
    SELLER |o--o{ TRANSACTION : "sellerId"
    USER ||--o{ TRANSACTION : "agentUserId"
    USER |o--o{ TRANSACTION : "coordinatorUserId"
    PIPELINE_STAGE ||--o{ TRANSACTION : "stageId"
    MORTGAGE_LOAN |o--o{ TRANSACTION : "mortgageLoanId"
    REFERRAL_PARTNER |o--o{ TRANSACTION : "referralPartnerId"
    TRANSACTION ||--o{ TRANSACTION_MILESTONE : "transactionId"
    USER ||--o{ TRANSACTION_MILESTONE : "ownerUserId"
    BUYER |o--o{ FINANCIAL_ESTIMATE : "buyerId"
    SELLER |o--o{ FINANCIAL_ESTIMATE : "sellerId"
    PROPERTY ||--o{ FINANCIAL_ESTIMATE : "propertyId"
```

## Compliance

```mermaid
erDiagram
    USER ||--o{ CONSENT_DISCLOSURE_VERSION : "publishedByUserId"
    CONTACT ||--o{ CONSENT_REQUEST : "contactId"
    LEAD |o--o{ CONSENT_REQUEST : "leadId"
    USER |o--o{ CONSENT_REQUEST : "sentByUserId"
    CONTACT ||--o{ CONSENT_RECORD : "contactId"
    LEAD |o--o{ CONSENT_RECORD : "leadId"
    CONSENT_REQUEST |o--o{ CONSENT_RECORD : "consentRequestId"
    CONSENT_DISCLOSURE_VERSION ||--o{ CONSENT_RECORD : "disclosureVersionId"
    CONSENT_RECORD |o--o{ CONSENT_RECORD : "supersedesConsentId"
    REFERRAL_PARTNER |o--o{ CONSENT_RECORD : "grantedToPartnerId"
    USER |o--o{ CONSENT_RECORD : "recordedByUserId"
    CONTACT |o--o{ DNC_ENTRY : "contactId"
    USER |o--o{ DNC_ENTRY : "addedByUserId"
    DNC_SCRUB_JOB |o--o{ DNC_ENTRY : "scrubJobId"
    USER ||--o{ DNC_SCRUB_JOB : "requestedByUserId"
    DNC_ENTRY ||--o{ DNC_RELEASE_REQUEST : "dncEntryId"
    USER ||--o{ DNC_RELEASE_REQUEST : "requestedByUserId"
    USER |o--o{ DNC_RELEASE_REQUEST : "reviewedByUserId"
    USER |o--o{ COMPLIANCE_CHECK : "overriddenByUserId"
    USER |o--o{ ACCESS_LOG : "userId"
    PORTAL_ACCOUNT |o--o{ ACCESS_LOG : "portalAccountId"
    USER |o--o{ AUDIT_LOG : "actorUserId"
    USER |o--o{ AUDIT_LOG : "impersonatedByUserId"
    IMPERSONATION_SESSION |o--o{ AUDIT_LOG : "impersonationSessionId"
```

## Customer Portals

```mermaid
erDiagram
    USER ||--o{ PORTAL_ACCOUNT : "invitedByUserId"
    WHITE_LABEL_CONFIGURATION |o--o{ PORTAL_ACCOUNT : "whiteLabelConfigId"
    PORTAL_ACCOUNT ||--o{ PORTAL_ACCESS_GRANT : "portalAccountId"
    ROLE ||--o{ PORTAL_ACCESS_GRANT : "roleId"
    USER ||--o{ PORTAL_ACCESS_GRANT : "grantedByUserId"
    PORTAL_ACCOUNT ||--o{ PORTAL_INVITATION : "portalAccountId"
    USER ||--o{ PORTAL_INVITATION : "invitedByUserId"
    MORTGAGE_LOAN ||--o{ LOAN_PARTNER_ACCESS : "loanId"
    REFERRAL_PARTNER ||--o{ LOAN_PARTNER_ACCESS : "partnerId"
    USER |o--o{ LOAN_PARTNER_ACCESS : "grantedByUserId"
    BORROWER |o--o{ LOAN_PARTNER_ACCESS : "grantedByBorrowerId"
    CONSENT_RECORD |o--o{ LOAN_PARTNER_ACCESS : "docSharingConsentId"
    USER ||--o{ ESIGNATURE_REQUEST : "sentByUserId"
    ESIGNATURE_REQUEST ||--o{ ESIGNATURE_SIGNER : "esignatureRequestId"
    PORTAL_ACCOUNT ||--o{ SCREEN_SHARE_SESSION : "portalAccountId"
    USER ||--o{ SCREEN_SHARE_SESSION : "hostUserId"
    CONSENT_RECORD |o--o{ SCREEN_SHARE_SESSION : "consentRecordId"
    PORTAL_ACCOUNT ||--o{ PORTAL_ACTIVITY : "portalAccountId"
    PORTAL_MESSAGE {
        string id PK
    }
```

## Communication

```mermaid
erDiagram
    USER ||--o{ COMMUNICATION_TEMPLATE : "createdByUserId"
    TEAM |o--o{ TEAM_INBOX : "teamId"
    USER }o--o{ TEAM_INBOX : "memberUserIds"
    CONTACT ||--o{ COMMUNICATION : "contactId"
    LEAD |o--o{ COMMUNICATION : "leadId"
    MORTGAGE_LOAN |o--o{ COMMUNICATION : "loanId"
    TRANSACTION |o--o{ COMMUNICATION : "transactionId"
    USER |o--o{ COMMUNICATION : "userId"
    TEAM_INBOX |o--o{ COMMUNICATION : "inboxId"
    COMMUNICATION_TEMPLATE |o--o{ COMMUNICATION : "templateId"
    AI_DRAFT |o--o{ COMMUNICATION : "aiDraftId"
    SEQUENCE_ENROLLMENT |o--o{ COMMUNICATION : "sequenceEnrollmentId"
    CONSENT_RECORD |o--o{ COMMUNICATION : "consentRecordId"
    COMMUNICATION ||--o| EMAIL_LOG : "communicationId"
    COMMUNICATION ||--o| SMS_LOG : "communicationId"
    COMMUNICATION ||--o| CALL_LOG : "communicationId"
    CONSENT_RECORD |o--o{ CALL_LOG : "recordingConsentRecordId"
    COMMUNICATION_TEMPLATE |o--o{ CALL_LOG : "voicemailTemplateId"
    AI_EXECUTION_LOG |o--o{ CALL_LOG : "aiExecutionLogId"
    USER ||--o{ FOLLOW_UP_SEQUENCE : "createdByUserId"
    FOLLOW_UP_SEQUENCE ||--o{ SEQUENCE_STEP : "sequenceId"
    COMMUNICATION_TEMPLATE |o--o{ SEQUENCE_STEP : "templateId"
    TASK_TYPE |o--o{ SEQUENCE_STEP : "taskTypeId"
    FOLLOW_UP_SEQUENCE ||--o{ SEQUENCE_ENROLLMENT : "sequenceId"
    LEAD ||--o{ SEQUENCE_ENROLLMENT : "leadId"
    LEAD ||--o{ APPOINTMENT : "leadId"
    CONTACT ||--o{ APPOINTMENT : "contactId"
    USER ||--o{ APPOINTMENT : "userId"
    APPOINTMENT |o--o{ APPOINTMENT : "rescheduledFromAppointmentId"
```

## AI Features

```mermaid
erDiagram
    USER ||--o{ AI_MODEL : "trainedByUserId"
    USER |o--o{ AI_MODEL : "deployedByUserId"
    LEAD ||--o{ AI_CONVERSION_PREDICTION : "leadId"
    AI_MODEL ||--o{ AI_CONVERSION_PREDICTION : "modelId"
    AI_EXECUTION_LOG ||--o{ AI_CONVERSION_PREDICTION : "aiExecutionLogId"
    USER ||--o{ AI_INSIGHT : "targetUserId"
    AI_MODEL ||--o{ AI_INSIGHT : "modelId"
    AI_EXECUTION_LOG ||--o{ AI_INSIGHT : "aiExecutionLogId"
    USER ||--o{ AI_SUGGESTION : "targetUserId"
    TASK |o--o{ AI_SUGGESTION : "resultingTaskId"
    AI_EXECUTION_LOG ||--o{ AI_SUGGESTION : "aiExecutionLogId"
    LEAD ||--o{ AI_DRAFT : "leadId"
    CONTACT ||--o{ AI_DRAFT : "contactId"
    USER ||--o{ AI_DRAFT : "draftedForUserId"
    USER |o--o{ AI_DRAFT : "reviewedByUserId"
    COMMUNICATION |o--o{ AI_DRAFT : "communicationId"
    AI_EXECUTION_LOG ||--o{ AI_DRAFT : "aiExecutionLogId"
    LEAD ||--o{ AI_VOICE_CALL_SCHEDULE : "leadId"
    CONTACT ||--o{ AI_VOICE_CALL_SCHEDULE : "contactId"
    USER ||--o{ AI_VOICE_CALL_SCHEDULE : "approverUserId"
    CONSENT_RECORD |o--o{ AI_VOICE_CALL_SCHEDULE : "consentRecordId"
    COMMUNICATION_TEMPLATE ||--o{ AI_VOICE_CALL_SCHEDULE : "scriptTemplateId"
    COMMUNICATION |o--o{ AI_VOICE_CALL_SCHEDULE : "communicationId"
    PORTAL_ACCOUNT ||--o{ AI_ASSISTANT_CONVERSATION : "portalAccountId"
    USER |o--o{ AI_ASSISTANT_CONVERSATION : "escalatedToUserId"
    AI_EXECUTION_LOG ||--o{ AI_ASSISTANT_CONVERSATION : "aiExecutionLogId"
    CONTACT ||--o| AI_CONVERSATION_MEMORY : "contactId"
    COMMUNICATION }o--o{ AI_CONVERSATION_MEMORY : "sourceCommunicationIds"
    LEAD ||--o{ AI_CHANNEL_DECISION : "leadId"
    AI_EXECUTION_LOG ||--o{ AI_CHANNEL_DECISION : "aiExecutionLogId"
    LEAD ||--o| AI_LEAD_RESURRECTION : "leadId"
    CONSENT_REQUEST |o--o{ AI_LEAD_RESURRECTION : "consentRequestId"
    AI_EXECUTION_LOG ||--o{ AI_LEAD_RESURRECTION : "aiExecutionLogId"
    AI_EXECUTION_LOG |o--o{ AI_GUARDRAIL_EVENT : "aiExecutionLogId"
    AI_MODEL |o--o{ AI_EXECUTION_LOG : "modelId"
```

## Task Management

```mermaid
erDiagram
    TASK_TYPE {
        string id PK
    }
    USER ||--o{ RECURRING_TASK_SCHEDULE : "assignedUserId"
    TASK_TYPE ||--o{ RECURRING_TASK_SCHEDULE : "taskTypeId"
    USER ||--o{ RECURRING_TASK_SCHEDULE : "createdByUserId"
    TASK_TYPE ||--o{ TASK : "taskTypeId"
    USER |o--o{ TASK : "assignedUserId"
    TEAM |o--o{ TASK : "assignedTeamId"
    USER |o--o{ TASK : "createdByUserId"
    WORKFLOW_AUTOMATION |o--o{ TASK : "workflowAutomationId"
    PIPELINE_STAGE_TASK |o--o{ TASK : "pipelineStageTaskId"
    RECURRING_TASK_SCHEDULE |o--o{ TASK : "recurrenceScheduleId"
    USER |o--o{ TASK : "completedByUserId"
    TASK ||--o{ TASK_ASSIGNMENT : "taskId"
    USER |o--o{ TASK_ASSIGNMENT : "fromUserId"
    USER |o--o{ TASK_ASSIGNMENT : "toUserId"
    TEAM |o--o{ TASK_ASSIGNMENT : "toTeamId"
    USER |o--o{ TASK_ASSIGNMENT : "assignedByUserId"
    TASK ||--o{ TASK_COMMENT : "taskId"
    USER ||--o{ TASK_COMMENT : "authorUserId"
    TASK ||--o{ TASK_ATTACHMENT : "taskId"
    LOAN_DOCUMENT |o--o{ TASK_ATTACHMENT : "loanDocumentId"
    USER ||--o{ TASK_ATTACHMENT : "uploadedByUserId"
    TASK ||--o{ TASK_HISTORY : "taskId"
    USER |o--o{ TASK_HISTORY : "actorUserId"
```

## Integrations

```mermaid
erDiagram
    INTEGRATION {
        string id PK
    }
    INTEGRATION ||--o{ INTEGRATION_CONFIGURATION : "integrationId"
    USER ||--o{ INTEGRATION_CONFIGURATION : "connectedByUserId"
    INTEGRATION_CONFIGURATION ||--o{ INTEGRATION_SYNC_LOG : "configurationId"
    INTEGRATION_CONFIGURATION ||--o{ LOS_FIELD_MAPPING : "configurationId"
    USER ||--o{ LOS_FIELD_MAPPING : "updatedByUserId"
```

## Marketing

```mermaid
erDiagram
    USER ||--o{ MARKETING_CAMPAIGN : "createdByUserId"
    PROPERTY |o--o{ MARKETING_CAMPAIGN : "propertyId"
    MARKETING_CAMPAIGN |o--o{ SMS_KEYWORD : "campaignId"
    LEAD_SOURCE ||--o{ SMS_KEYWORD : "leadSourceId"
    MARKETING_CAMPAIGN ||--o{ CAMPAIGN_STEP : "campaignId"
    COMMUNICATION_TEMPLATE |o--o{ CAMPAIGN_STEP : "templateId"
    MARKETING_CAMPAIGN ||--o{ CAMPAIGN_RECIPIENT : "campaignId"
    CONTACT ||--o{ CAMPAIGN_RECIPIENT : "contactId"
    CONSENT_RECORD |o--o{ CAMPAIGN_RECIPIENT : "consentRecordId"
    CAMPAIGN_RECIPIENT ||--o{ CAMPAIGN_ACTIVITY : "recipientId"
    MARKETING_CAMPAIGN ||--o{ CAMPAIGN_ACTIVITY : "campaignId"
    CONTACT |o--o{ EMAIL_SUPPRESSION : "contactId"
```

## HR & Team Communication

```mermaid
erDiagram
    USER ||--o{ HOLIDAY : "markedByUserId"
    USER ||--o{ LEAVE_RECORD : "userId"
    USER ||--o{ LEAVE_RECORD : "markedByUserId"
    USER ||--o{ LEAVE_REQUEST : "userId"
    USER ||--o{ LEAVE_REQUEST : "appliedByUserId"
    USER |o--o{ LEAVE_REQUEST : "decidedByUserId"
    USER |o--o{ LEAVE_REQUEST : "cancelledByUserId"
    LEAVE_RECORD |o--o{ LEAVE_REQUEST : "leaveId"
    USER ||--o{ ATTENDANCE_RECORD : "userId"
    ROLE ||--o{ ATTENDANCE_RECORD : "roleId"
    TEAM ||--o{ ATTENDANCE_RECORD : "teamId"
    ATTENDANCE_CORRECTION |o--o{ ATTENDANCE_RECORD : "correctionId"
    USER |o--o{ ATTENDANCE_RECORD : "approverUserId"
    ATTENDANCE_RECORD ||--o| ATTENDANCE_CORRECTION : "attendanceRecordId"
    USER ||--o{ ATTENDANCE_CORRECTION : "requestedByUserId"
    USER ||--o{ ATTENDANCE_CORRECTION : "approverUserId"
    TEAM |o--o{ TEAM_CHAT_CHANNEL : "teamId"
    USER }o--o{ TEAM_CHAT_CHANNEL : "memberUserIds"
    USER ||--o{ TEAM_CHAT_CHANNEL : "createdByUserId"
    TEAM_CHAT_CHANNEL ||--o{ TEAM_CHAT_MESSAGE : "channelId"
    USER ||--o{ TEAM_CHAT_MESSAGE : "senderUserId"
    TEAM_CHAT_CHANNEL |o--o{ TEAM_ANNOUNCEMENT : "channelId"
    USER ||--o{ TEAM_ANNOUNCEMENT : "postedByUserId"
    USER }o--o{ TEAM_ANNOUNCEMENT : "acknowledgedByUserIds"
    USER ||--o{ TEAM_MEETING : "organizerUserId"
    USER }o--o{ TEAM_MEETING : "attendeeUserIds"
    INTEGRATION_CONFIGURATION |o--o{ TEAM_MEETING : "integrationConfigurationId"
```

## Billing & Finance

```mermaid
erDiagram
    SUBSCRIPTION_PLAN ||--o{ SUBSCRIPTION : "planId"
    RESELLER |o--o{ SUBSCRIPTION : "resellerId"
    SUBSCRIPTION |o--o{ SUBSCRIPTION : "previousSubscriptionId"
    SUBSCRIPTION ||--o{ SUBSCRIPTION_ADDON : "subscriptionId"
    MODULE ||--o{ SUBSCRIPTION_ADDON : "moduleId"
    SUBSCRIPTION ||--o{ INVOICE : "subscriptionId"
    RESELLER |o--o{ INVOICE : "resellerId"
    INVOICE ||--o{ INVOICE_ITEM : "invoiceId"
    MODULE |o--o{ INVOICE_ITEM : "moduleId"
    CREDIT_PACKAGE |o--o{ INVOICE_ITEM : "creditPackageId"
    INVOICE ||--o{ PAYMENT_TRANSACTION : "invoiceId"
    SUBSCRIPTION ||--o{ PAYMENT_TRANSACTION : "subscriptionId"
    RESELLER |o--o{ PAYMENT_TRANSACTION : "resellerId"
    USER |o--o{ PAYMENT_TRANSACTION : "recordedByUserId"
    PAYMENT_TRANSACTION |o--o{ PAYMENT_TRANSACTION : "refundOfPaymentId"
    INVOICE |o--o{ PAYMENT_REQUEST : "invoiceId"
    USER ||--o{ PAYMENT_REQUEST : "sentByUserId"
    INVOICE ||--o{ BILLING_ADJUSTMENT : "invoiceId"
    USER |o--o{ BILLING_ADJUSTMENT : "appliedByUserId"
    INVOICE ||--o{ BILLING_ANOMALY : "invoiceId"
    PAYMENT_TRANSACTION |o--o{ BILLING_ANOMALY : "paymentId"
    USER |o--o{ BILLING_ANOMALY : "resolvedByUserId"
```

## Financial Governance

```mermaid
erDiagram
    CREDIT_PACKAGE {
        string id PK
    }
    USAGE_WALLET {
        string id PK
    }
    USAGE_WALLET ||--o{ WALLET_LEDGER_ENTRY : "walletId"
    USAGE_WALLET ||--o{ USAGE_RECORD : "walletId"
    WALLET_LEDGER_ENTRY ||--o| USAGE_RECORD : "ledgerEntryId"
    USAGE_WALLET ||--o{ CREDIT_RISK_ALERT : "walletId"
    NOTIFICATION ||--o{ CREDIT_RISK_ALERT : "notificationId"
    USER }o--o{ CREDIT_RISK_ALERT : "notifiedUserIds"
    USER |o--o{ COMMISSION_RECORD : "userId"
    REFERRAL_PARTNER |o--o{ COMMISSION_RECORD : "partnerId"
    MORTGAGE_LOAN ||--o{ PROCESSING_FEE : "loanId"
    RESELLER ||--o{ RESELLER_REVENUE_SHARE : "resellerId"
    PAYMENT_TRANSACTION ||--o| RESELLER_REVENUE_SHARE : "paymentId"
    RESELLER |o--o{ FINANCIAL_LEDGER_ENTRY : "resellerId"
```

## Authentication

```mermaid
erDiagram
    USER ||--o{ SSO_CONFIGURATION : "configuredByUserId"
    TENANT_SETTING |o--o{ AUTH_POLICY : "tenantSettingId"
    SSO_CONFIGURATION |o--o{ AUTH_POLICY : "ssoConfigurationId"
    AUTH_POLICY ||--o{ AUTH_CREDENTIAL : "authPolicyId"
    AUTH_CREDENTIAL ||--o{ MFA_FACTOR : "credentialId"
    AUTH_CREDENTIAL ||--o{ MFA_CHALLENGE : "credentialId"
    MFA_FACTOR ||--o{ MFA_CHALLENGE : "factorId"
    AUTH_CREDENTIAL ||--o{ TRUSTED_DEVICE : "credentialId"
    PORTAL_ACCOUNT ||--o{ PORTAL_SESSION : "portalAccountId"
    TRUSTED_DEVICE ||--o{ PORTAL_SESSION : "trustedDeviceId"
    AUTH_CREDENTIAL |o--o{ LOGIN_ATTEMPT : "credentialId"
    MFA_CHALLENGE |o--o{ LOGIN_ATTEMPT : "mfaChallengeId"
    TRUSTED_DEVICE |o--o{ LOGIN_ATTEMPT : "trustedDeviceId"
    ACCESS_LOG |o--o{ LOGIN_ATTEMPT : "accessLogId"
    AUTH_CREDENTIAL ||--o{ REFRESH_TOKEN : "credentialId"
    REFRESH_TOKEN |o--o{ REFRESH_TOKEN : "rotatedFromTokenId"
    AUTH_CREDENTIAL ||--o{ PASSWORD_RESET_REQUEST : "credentialId"
    USER |o--o{ PASSWORD_RESET_REQUEST : "requestedByUserId"
    AUTH_CREDENTIAL ||--o{ EMAIL_VERIFICATION : "credentialId"
    AUTH_CREDENTIAL ||--o| EXTERNAL_IDENTITY : "credentialId"
    USER ||--o{ EXTERNAL_IDENTITY : "userId"
    SSO_CONFIGURATION ||--o{ EXTERNAL_IDENTITY : "ssoConfigurationId"
    AUTH_CREDENTIAL ||--o| ACCESS_TOKEN_CLAIMS : "credentialId"
```

## Dashboard & Reporting

```mermaid
erDiagram
    TEAM |o--o{ PRODUCTION_GOAL : "teamId"
    USER |o--o{ PRODUCTION_GOAL : "userId"
    USER ||--o{ PRODUCTION_GOAL : "setByUserId"
    PRODUCTION_GOAL ||--o| REVENUE_PROJECTION : "goalId"
    LEAD }o--o{ REVENUE_PROJECTION : "pipelineLeadIds"
    DASHBOARD_METRIC {
        string id PK
    }
    USER ||--o{ DASHBOARD_LAYOUT : "userId"
    ROLE ||--o{ DASHBOARD_WIDGET_VISIBILITY : "roleId"
    USER ||--o{ DASHBOARD_WIDGET_VISIBILITY : "configuredByUserId"
    ROLE }o--o{ REPORT_DEFINITION : "allowedRoleIds"
    REPORT_DEFINITION ||--o{ REPORT_RESULT : "reportDefinitionId"
    USER ||--o{ REPORT_RESULT : "generatedByUserId"
```

## Notifications & Support

```mermaid
erDiagram
    RESELLER |o--o{ SUPPORT_TICKET : "resellerId"
    USER ||--o{ SUPPORT_TICKET : "openedByUserId"
    USER ||--o{ SUPPORT_TICKET : "assignedToUserId"
    SUPPORT_TICKET ||--o{ SUPPORT_TICKET_MESSAGE : "ticketId"
    USER ||--o{ SUPPORT_TICKET_MESSAGE : "authorUserId"
    NOTIFICATION {
        string id PK
    }
```

## Tenant isolation

Every entity listed with `tenantScoped: true` in `MOCK_DATA_INDEX.json` carries `tenantId` (TENANT ||--o{ ENTITY). Those edges are omitted above for readability; the validator enforces that a child and its parent never belong to different tenants unless the reference is marked as a platform/cross-tenant reference.
