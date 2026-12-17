// Sample company policy content used to generate seed PDFs. Fictional company "Acme Corp".
export const SAMPLE_POLICIES = [
  {
    title: 'Leave Policy',
    fileName: 'leave-policy.pdf',
    description: 'Annual, sick, casual and unpaid leave entitlements and the application process.',
    sections: [
      ['1. Purpose', 'This policy explains the types of leave available to employees of Acme Corp, how many days each employee may take, and how to apply for leave.'],
      ['2. Annual Leave Entitlements', 'Every full-time employee is entitled to 12 days of casual leave, 10 days of sick leave and 15 days of earned leave per calendar year. Part-time employees receive leave on a pro-rata basis. In total, a full-time employee can take 37 days of paid leave per year, excluding maternity and paternity leave.'],
      ['3. Casual Leave', 'Casual leave is intended for personal matters and short absences. Casual leave must be applied for at least 2 working days in advance. A maximum of 3 consecutive days of casual leave may be taken at one time. Unused casual leave lapses at the end of the calendar year and cannot be carried forward.'],
      ['4. Sick Leave', 'Sick leave may be taken when an employee is unwell. To apply for sick leave, the employee should inform their reporting manager before 10:00 AM on the day of absence and submit a sick leave request in the PeoplePilot portal by selecting the leave type "Sick Leave". A medical certificate from a registered doctor is required for sick leave longer than 2 consecutive days. Unused sick leave does not carry forward.'],
      ['5. Earned Leave', 'Earned leave is planned vacation time and must be applied for at least 14 days in advance. Up to 10 days of unused earned leave may be carried forward to the next calendar year. Earned leave may be encashed at the time of resignation at the basic salary rate.'],
      ['6. Unpaid Leave', 'Employees who have exhausted their paid leave may request up to 30 days of unpaid leave per year, subject to manager and HR approval.'],
      ['7. How to Apply for Leave', 'All leave must be requested through the Leave Management section of the PeoplePilot portal. Select the leave type, start date and end date, and enter a reason. Requests are reviewed by HR, normally within 2 working days. Employees can track the status of their request (Pending, Approved or Rejected) in the portal. Leave taken without approval will be treated as unauthorised absence.'],
      ['8. Public Holidays', 'Acme Corp observes 10 public holidays each year. The holiday calendar is published by HR in December for the following year.'],
    ],
  },
  {
    title: 'Work From Home Policy',
    fileName: 'work-from-home-policy.pdf',
    description: 'Eligibility, schedule and expectations for remote and hybrid work.',
    sections: [
      ['1. Overview', 'Acme Corp follows a hybrid work model. This policy describes when employees may work from home (WFH) and what is expected of them while working remotely.'],
      ['2. Eligibility', 'Employees who have completed their 3-month probation period are eligible for work from home. Roles that require physical presence, such as facilities and front-desk staff, are not eligible.'],
      ['3. Schedule', 'Eligible employees may work from home up to 2 days per week. The office days are Tuesday, Wednesday and Thursday, and at least 3 of these must be attended in person each week unless the manager approves otherwise. Fully remote arrangements require written approval from the department head and HR.'],
      ['4. Requesting WFH', 'Regular WFH days should be agreed with the reporting manager. Ad-hoc work from home should be requested from the manager at least 1 day in advance by email or chat.'],
      ['5. Expectations', 'While working from home, employees must be reachable on company chat and email during core hours of 10:00 AM to 4:00 PM, attend scheduled meetings with video on where possible, and use the company VPN for all work systems.'],
      ['6. Equipment and Allowance', 'The company provides a laptop and headset. Employees on the hybrid model receive a one-time home office allowance of 300 USD and a monthly internet allowance of 25 USD.'],
    ],
  },
  {
    title: 'Parental Leave Policy',
    fileName: 'parental-leave-policy.pdf',
    description: 'Maternity, paternity and adoption leave.',
    sections: [
      ['1. Maternity Leave', 'Female employees who have been employed for at least 80 days in the 12 months preceding the expected date of delivery are entitled to 26 weeks (182 days) of fully paid maternity leave for the first two children. For the third child onwards, maternity leave is 12 weeks. Up to 8 weeks of maternity leave may be taken before the expected delivery date.'],
      ['2. Applying for Maternity Leave', 'Employees should notify HR in writing at least 8 weeks before the planned start of maternity leave and submit a request in the portal with the leave type "Maternity Leave", attaching a medical certificate stating the expected delivery date.'],
      ['3. Paternity Leave', 'Male employees and non-birthing partners are entitled to 15 days of paid paternity leave, which must be taken within 3 months of the birth or adoption of the child. Paternity leave can be taken in up to two blocks.'],
      ['4. Adoption Leave', 'Employees adopting a child below 3 months of age are entitled to 12 weeks of paid adoption leave.'],
      ['5. Return to Work', 'After maternity leave, employees may request a flexible schedule or additional work-from-home days for up to 6 months, subject to manager approval. The company provides a creche allowance of 100 USD per month for children under 3 years.'],
    ],
  },
];
