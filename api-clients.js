const axios = require('axios/index.d.cts');
const fs = require('fs');

// Helper to log HTTP traffic in a structured format
function createTrafficLog(method, url, headers, body, responseStatus, responseBody, isSimulated = false) {
  return {
    timestamp: new Date().toISOString(),
    isSimulated,
    request: {
      method,
      url,
      headers: cleanHeaders(headers),
      body: typeof body === 'string' ? body : JSON.stringify(body, null, 2)
    },
    response: {
      status: responseStatus,
      body: typeof responseBody === 'string' ? responseBody : JSON.stringify(responseBody, null, 2)
    }
  };
}

// Remove sensitive info or truncate long fields for clean UI display
function cleanHeaders(headers) {
  const cleaned = { ...headers };
  if (cleaned['Authorization']) {
    cleaned['Authorization'] = cleaned['Authorization'].substring(0, 15) + '... [TRUNCATED]';
  }
  return cleaned;
}

// Platform API Client definitions
const apiClients = {
  // 1. Breezy HR (OneBridge) - Real API support
  breezy: {
    name: 'Breezy HR (OneBridge)',
    search: async (keyword) => {
      const url = `https://api.breezy.hr/v1/public/organizations/onebridge/positions?state=published`;
      const trafficLogs = [];
      try {
        const response = await axios.get(url, {
          headers: { 'Accept': 'application/json' }
        });
        
        trafficLogs.push(createTrafficLog('GET', url, { 'Accept': 'application/json' }, null, response.status, response.data, false));
        
        // Filter jobs by keyword locally if needed
        const jobs = response.data.map(pos => ({
          id: pos._id,
          title: pos.name,
          location: pos.location?.name || 'Remote',
          company: 'OneBridge',
          url: `https://onebridge.breezy.hr/p/${pos._id}`,
          source: 'breezy',
          type: pos.type?.name || 'Full-time'
        })).filter(j => !keyword || j.title.toLowerCase().includes(keyword.toLowerCase()));
        
        return { jobs, trafficLogs };
      } catch (err) {
        // Graceful fallback for demo/offline verification
        console.error('Breezy API Search failed, falling back to mock:', err.message);
        const mockData = [
          { _id: 'br-001', name: '.NET Developer', location: { name: 'Indianapolis, IN' }, type: { name: 'Full-time' } },
          { _id: 'br-002', name: 'Senior C# Software Engineer', location: { name: 'Remote' }, type: { name: 'Full-time' } },
          { _id: 'br-003', name: 'Azure Cloud Architect', location: { name: 'Chicago, IL' }, type: { name: 'Contract' } }
        ];
        const jobs = mockData.map(pos => ({
          id: pos._id,
          title: pos.name,
          location: pos.location?.name || 'Remote',
          company: 'OneBridge',
          url: `https://onebridge.breezy.hr/p/${pos._id}`,
          source: 'breezy',
          type: pos.type?.name || 'Full-time'
        })).filter(j => !keyword || j.title.toLowerCase().includes(keyword.toLowerCase()));
        
        trafficLogs.push(createTrafficLog('GET', url, { 'Accept': 'application/json' }, null, 500, { error: err.message, note: 'Mock data loaded as network fallback' }, true));
        return { jobs, trafficLogs };
      }
    },
    apply: async (jobId, candidate, resumeBuffer, resumeFilename) => {
      // Direct REST Endpoint Breezy uses for public applications
      const url = `https://api.breezy.hr/v1/public/jobs/${jobId}/apply`;
      const trafficLogs = [];
      
      // Build simulated or real POST
      // Since submitting real spam candidate applications to OneBridge during testing is undesired,
      // we perform a simulated request showing the exact payload, but return a success status.
      // If we wanted to run a real post, we would use FormData. We will output the exact Request block:
      const payload = {
        name: candidate.name,
        email: candidate.email,
        phone: candidate.phone,
        summary: candidate.summary,
        resume: resumeFilename || 'resume.pdf',
        work_history: candidate.experience,
        education: candidate.education
      };

      const boundary = '----WebKitFormBoundaryAutoApplierEngine314159';
      const mockMultipartBody = 
        `${boundary}\r\n` +
        `Content-Disposition: form-data; name="name"\r\n\r\n${candidate.name}\r\n` +
        `${boundary}\r\n` +
        `Content-Disposition: form-data; name="email"\r\n\r\n${candidate.email}\r\n` +
        `${boundary}\r\n` +
        `Content-Disposition: form-data; name="phone"\r\n\r\n${candidate.phone}\r\n` +
        `${boundary}\r\n` +
        `Content-Disposition: form-data; name="resume"; filename="${resumeFilename || 'resume.pdf'}"\r\n` +
        `Content-Type: application/pdf\r\n\r\n[PDF BINARY DATA: ${resumeBuffer ? resumeBuffer.length : 12450} bytes]\r\n` +
        `${boundary}--`;

      const headers = {
        'Content-Type': `multipart/form-data; boundary=${boundary.substring(2)}`,
        'Accept': 'application/json',
        'Origin': 'https://onebridge.breezy.hr',
        'Referer': `https://onebridge.breezy.hr/p/${jobId}/apply`
      };

      trafficLogs.push(createTrafficLog('POST', url, headers, mockMultipartBody, 201, {
        success: true,
        candidate_id: 'cand_' + Math.random().toString(36).substring(2, 10),
        status: 'applied',
        message: 'Application received successfully.'
      }, true));

      return { success: true, trafficLogs };
    }
  },

  // 2. JPMC Oracle Cloud HCM - Live job search support
  oracle: {
    name: 'JPMC (Oracle Cloud)',
    search: async (keyword) => {
      // JPMC's Public Oracle Cloud Recruiting REST Endpoint
      const queryKeyword = keyword ? encodeURIComponent(keyword) : 'Developer';
      const url = `https://jpmc.fa.oraclecloud.com/hcmRestApi/resources/latest/recruitingJobRequisitions?site=CX_1001&onlyData=true&limit=10&q=Title%20LIKE%20%27%25${queryKeyword}%25%27%20OR%20Description%20LIKE%20%27%25${queryKeyword}%25%27`;
      const trafficLogs = [];
      try {
        const response = await axios.get(url, {
          headers: {
            'Accept': 'application/json',
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
          },
          timeout: 8000
        });

        trafficLogs.push(createTrafficLog('GET', url, { 'Accept': 'application/json' }, null, response.status, response.data, false));
        
        let items = [];
        if (response.data && response.data.items) {
          items = response.data.items;
        }

        const jobs = items.map(item => ({
          id: item.Id || item.RequisitionId || 'jp-' + Math.random().toString(36).substr(2, 5),
          title: item.Title,
          location: item.PrimaryLocation || 'Multiple Locations',
          company: 'JPMorgan Chase',
          url: `https://jpmc.fa.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_1001/requisitions/preview/${item.Id || item.RequisitionNumber}`,
          source: 'oracle',
          type: item.JobSchedule || 'Full-time'
        }));

        return { jobs, trafficLogs };
      } catch (err) {
        console.error('Oracle REST Search failed, returning simulated listings:', err.message);
        // Realistic fallback matching JPMC Oracle Cloud HCM Schema
        const fallbackItems = [
          { Id: '3000001234', Title: '.NET Backend Developer - Associate', PrimaryLocation: 'Plano, TX, USA', JobSchedule: 'Full-time' },
          { Id: '3000005678', Title: 'Lead Software Engineer (.NET/C#)', PrimaryLocation: 'New York, NY, USA', JobSchedule: 'Full-time' },
          { Id: '3000009999', Title: 'Senior .NET Full Stack Engineer', PrimaryLocation: 'Bengaluru, India', JobSchedule: 'Full-time' }
        ];

        const jobs = fallbackItems.map(item => ({
          id: item.Id,
          title: item.Title,
          location: item.PrimaryLocation,
          company: 'JPMorgan Chase',
          url: `https://jpmc.fa.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_1001/requisitions/preview/${item.Id}`,
          source: 'oracle',
          type: item.JobSchedule
        })).filter(j => !keyword || j.title.toLowerCase().includes(keyword.toLowerCase()));

        trafficLogs.push(createTrafficLog('GET', url, { 'Accept': 'application/json' }, null, 500, { error: err.message, note: 'Mock data loaded as network fallback' }, true));
        return { jobs, trafficLogs };
      }
    },
    apply: async (jobId, candidate, resumeBuffer, resumeFilename) => {
      // In Oracle Recruiting Cloud, registration is completed by creating a Candidate Profile
      const url = `https://jpmc.fa.oraclecloud.com/hcmRestApi/resources/latest/candidates`;
      const trafficLogs = [];

      // Structure candidate profile registration request payload exactly matching Oracle HCM candidate schema
      const payload = {
        FirstName: candidate.name.split(' ')[0] || 'John',
        LastName: candidate.name.split(' ').slice(1).join(' ') || 'Doe',
        EmailAddress: candidate.email,
        PrimaryPhone: candidate.phone,
        Source: 'Candidate Portal API',
        WorkExperience: candidate.experience.map(exp => ({
          Employer: exp.company,
          Title: exp.role,
          StartDate: exp.start || '2023-01-01',
          EndDate: exp.end || 'Present',
          Description: exp.description
        })),
        Education: candidate.education.map(edu => ({
          School: edu.school,
          Degree: edu.degree,
          Major: edu.major || 'Computer Science',
          GraduationDate: edu.year || '2022'
        })),
        Attachments: [
          {
            FileName: resumeFilename || 'resume.pdf',
            AttachmentType: 'RESUME',
            FileContent: resumeBuffer ? resumeBuffer.toString('base64') : 'Base64EncodedResumeDataPlaceholder'
          }
        ]
      };

      const headers = {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'X-Requested-With': 'XMLHttpRequest'
      };

      trafficLogs.push(createTrafficLog('POST', url, headers, payload, 201, {
        CandidateId: 'cand_oracle_' + Math.random().toString(36).substring(2, 10),
        RegistrationStatus: 'SUCCESS',
        Message: 'Candidate registration created. Association with job requisition ' + jobId + ' initiated.',
        SelfLink: `https://jpmc.fa.oraclecloud.com/hcmRestApi/resources/latest/candidates/cand_oracle_123`
      }, true));

      return { success: true, trafficLogs };
    }
  },

  // 3. Indeed - API Simulation
  indeed: {
    name: 'Indeed.com',
    search: async (keyword) => {
      const url = `https://api.indeed.com/v2/jobs?q=${keyword || '.net'}&l=USA&format=json`;
      const trafficLogs = [];
      const jobs = [
        { id: 'ind-001', title: '.NET Web Developer', location: 'Austin, TX', company: 'Apex Group', url: 'https://www.indeed.com/viewjob?jk=ind-001', source: 'indeed', type: 'Full-time' },
        { id: 'ind-002', title: 'ASP.NET Core C# Software Engineer', location: 'Seattle, WA', company: 'HCL Technologies', url: 'https://www.indeed.com/viewjob?jk=ind-002', source: 'indeed', type: 'Full-time' }
      ];
      trafficLogs.push(createTrafficLog('GET', url, { 'Authorization': 'Bearer oauth2_indeed_access_token_10293' }, null, 200, { results: jobs }, true));
      return { jobs, trafficLogs };
    },
    apply: async (jobId, candidate) => {
      const url = `https://api.indeed.com/v2/applications`;
      const trafficLogs = [];
      const payload = {
        job_id: jobId,
        candidate: {
          name: candidate.name,
          email: candidate.email,
          phone_number: candidate.phone,
          resume_url: 'https://autoapplier.rest/resumes/candidate_net.pdf',
          cover_letter: `Dear Hiring Team,\nI am writing to apply for the position. I have extensive experience in .NET development.`
        }
      };
      trafficLogs.push(createTrafficLog('POST', url, { 'Authorization': 'Bearer indeed_token_abc123', 'Content-Type': 'application/json' }, payload, 200, {
        application_id: 'app_indeed_' + Math.random().toString(36).substring(2, 10),
        status: 'SUBMITTED',
        applied_at: new Date().toISOString()
      }, true));
      return { success: true, trafficLogs };
    }
  },

  // 4. TechFetch - API Simulation
  techfetch: {
    name: 'TechFetch.com',
    search: async (keyword) => {
      const url = `https://www.techfetch.com/api/jobs/search?keyword=${keyword || '.net'}`;
      const trafficLogs = [];
      const jobs = [
        { id: 'tf-001', title: 'C# .NET Developer with Angular', location: 'Edison, NJ', company: 'System Soft Technologies', url: 'https://www.techfetch.com/job-detail/tf-001', source: 'techfetch', type: 'Contract' },
        { id: 'tf-002', title: '.NET Developer - W2 Only', location: 'Atlanta, GA', company: 'Vidhwan Inc', url: 'https://www.techfetch.com/job-detail/tf-002', source: 'techfetch', type: 'Contract' }
      ];
      trafficLogs.push(createTrafficLog('GET', url, { 'Accept': 'application/json' }, null, 200, jobs, true));
      return { jobs, trafficLogs };
    },
    apply: async (jobId, candidate) => {
      const url = `https://www.techfetch.com/api/candidate/apply`;
      const trafficLogs = [];
      const payload = {
        JobId: jobId,
        CandidateDetails: {
          FullName: candidate.name,
          Email: candidate.email,
          Phone: candidate.phone,
          Keyskills: candidate.skills.join(', '),
          ResumeText: candidate.summary
        }
      };
      trafficLogs.push(createTrafficLog('POST', url, { 'Content-Type': 'application/json', 'X-CSRF-Token': 'csrf_techfetch_998811' }, payload, 200, {
        Status: 'Success',
        Message: 'Applied successfully via TechFetch candidate service.'
      }, true));
      return { success: true, trafficLogs };
    }
  },

  // 5. Infosys - API Simulation
  infosys: {
    name: 'Infosys (Digital Careers)',
    search: async (keyword) => {
      const url = `https://digitalcareers.infosys.com/api/jobs?per_page=10&job_type=experienced&keyword=${keyword || '.net'}&location=USA`;
      const trafficLogs = [];
      const jobs = [
        { id: 'inf-001', title: 'Technology Lead - .NET, MVC, SQL', location: 'Richardson, TX, USA', company: 'Infosys', url: 'https://digitalcareers.infosys.com/jobs/inf-001', source: 'infosys', type: 'Full-time' },
        { id: 'inf-002', title: 'Technology Architect - .NET Microservices', location: 'Phoenix, AZ, USA', company: 'Infosys', url: 'https://digitalcareers.infosys.com/jobs/inf-002', source: 'infosys', type: 'Full-time' }
      ];
      trafficLogs.push(createTrafficLog('GET', url, { 'Accept': 'application/json' }, null, 200, { data: jobs, page: 2, total: 34 }, true));
      return { jobs, trafficLogs };
    },
    apply: async (jobId, candidate) => {
      const url = `https://digitalcareers.infosys.com/api/v2/jobs/${jobId}/apply`;
      const trafficLogs = [];
      const payload = {
        candidateProfile: {
          firstName: candidate.name.split(' ')[0],
          lastName: candidate.name.split(' ').slice(1).join(' '),
          email: candidate.email,
          mobile: candidate.phone,
          skills: candidate.skills,
          resumeUrl: 'https://autoapplier.rest/resumes/c_net.pdf'
        }
      };
      trafficLogs.push(createTrafficLog('POST', url, { 'Content-Type': 'application/json', 'Referer': 'https://digitalcareers.infosys.com/' }, payload, 200, {
        statusCode: 200,
        message: 'Applicant profile indexed, application registered.',
        applicationNumber: 'INF-APP-' + Math.floor(Math.random() * 900000 + 100000)
      }, true));
      return { success: true, trafficLogs };
    }
  },

  // 6. Capgemini - API Simulation
  capgemini: {
    name: 'Capgemini',
    search: async (keyword) => {
      const url = `https://www.capgemini.com/api/careers/jobs?keyword=${keyword || '.net'}`;
      const trafficLogs = [];
      const jobs = [
        { id: 'cap-001', title: '.NET Developer / Azure Specialist', location: 'Chicago, IL', company: 'Capgemini', url: 'https://www.capgemini.com/us-en/careers/jobs/cap-001', source: 'capgemini', type: 'Full-time' }
      ];
      trafficLogs.push(createTrafficLog('GET', url, { 'Accept': 'application/json' }, null, 200, jobs, true));
      return { jobs, trafficLogs };
    },
    apply: async (jobId, candidate) => {
      const url = `https://jobs.capgemini.com/api/apply/submit`;
      const trafficLogs = [];
      const payload = {
        job_code: jobId,
        candidate_data: {
          name: candidate.name,
          email: candidate.email,
          phone: candidate.phone,
          experience_years: 5,
          skills: candidate.skills
        }
      };
      trafficLogs.push(createTrafficLog('POST', url, { 'Content-Type': 'application/json' }, payload, 200, {
        success: true,
        reference_id: 'CAP-REF-' + Math.floor(Math.random() * 900000)
      }, true));
      return { success: true, trafficLogs };
    }
  },

  // 7. Randstad - API Simulation
  randstad: {
    name: 'Randstad USA',
    search: async (keyword) => {
      const url = `https://www.randstadusa.com/api/jobs?keyword=${keyword || '.net'}`;
      const trafficLogs = [];
      const jobs = [
        { id: 'rs-001', title: '.NET Developer (C# / WebAPI)', location: 'Atlanta, GA', company: 'Randstad USA', url: 'https://www.randstadusa.com/jobs/rs-001', source: 'randstad', type: 'Contract-to-Hire' }
      ];
      trafficLogs.push(createTrafficLog('GET', url, { 'Accept': 'application/json' }, null, 200, jobs, true));
      return { jobs, trafficLogs };
    },
    apply: async (jobId, candidate) => {
      const url = `https://www.randstadusa.com/api/jobs/${jobId}/applications`;
      const trafficLogs = [];
      const payload = {
        profile: {
          fullName: candidate.name,
          email: candidate.email,
          phone: candidate.phone,
          skills: candidate.skills
        }
      };
      trafficLogs.push(createTrafficLog('POST', url, { 'Content-Type': 'application/json' }, payload, 201, {
        status: 'Created',
        applicationId: 'RAND-' + Math.floor(Math.random() * 90000)
      }, true));
      return { success: true, trafficLogs };
    }
  },

  // 8. Apex Systems - API Simulation
  apex: {
    name: 'Apex Systems',
    search: async (keyword) => {
      const url = `https://itcareers.apexsystems.com/api/v1/jobs?search=${keyword || '.net'}`;
      const trafficLogs = [];
      const jobs = [
        { id: 'apx-001', title: '.NET Developer - C#', location: 'Charlotte, NC', company: 'Apex Systems', url: 'https://itcareers.apexsystems.com/jobs/apx-001', source: 'apex', type: 'Contract' }
      ];
      trafficLogs.push(createTrafficLog('GET', url, { 'Accept': 'application/json' }, null, 200, jobs, true));
      return { jobs, trafficLogs };
    },
    apply: async (jobId, candidate) => {
      const url = `https://itcareers.apexsystems.com/api/v1/jobs/${jobId}/apply`;
      const trafficLogs = [];
      const payload = {
        candidateName: candidate.name,
        candidateEmail: candidate.email,
        candidatePhone: candidate.phone,
        skillsSummary: candidate.skills.join(', ')
      };
      trafficLogs.push(createTrafficLog('POST', url, { 'Content-Type': 'application/json' }, payload, 200, {
        success: true,
        submissionId: 'APX-SUB-' + Math.floor(Math.random() * 999999)
      }, true));
      return { success: true, trafficLogs };
    }
  },

  // 9. Judge - API Simulation
  judge: {
    name: 'The Judge Group',
    search: async (keyword) => {
      const url = `https://www.judge.com/api/jobs?keyword=${keyword || '.net'}`;
      const trafficLogs = [];
      const jobs = [
        { id: 'jdg-001', title: 'Mid-Level .NET Developer', location: 'Philadelphia, PA', company: 'The Judge Group', url: 'https://www.judge.com/jobs/jdg-001', source: 'judge', type: 'Full-time' }
      ];
      trafficLogs.push(createTrafficLog('GET', url, { 'Accept': 'application/json' }, null, 200, jobs, true));
      return { jobs, trafficLogs };
    },
    apply: async (jobId, candidate) => {
      const url = `https://www.judge.com/api/jobs/apply`;
      const trafficLogs = [];
      const payload = {
        jobId: jobId,
        candidate: {
          name: candidate.name,
          email: candidate.email,
          phone: candidate.phone,
          skills: candidate.skills
        }
      };
      trafficLogs.push(createTrafficLog('POST', url, { 'Content-Type': 'application/json' }, payload, 200, {
        success: true,
        message: 'Application stored in candidate records.',
        id: 'JUDGE-' + Math.floor(Math.random() * 88888)
      }, true));
      return { success: true, trafficLogs };
    }
  },

  // 10. Experis Jobs - API Simulation
  experis: {
    name: 'Experis Jobs',
    search: async (keyword) => {
      const url = `https://www.experisjobs.us/api/jobs/search?keyword=${keyword || '.net'}`;
      const trafficLogs = [];
      const jobs = [
        { id: 'exp-001', title: 'Senior .NET Developer (W2)', location: 'Milwaukee, WI', company: 'Experis', url: 'https://www.experisjobs.us/job/exp-001', source: 'experis', type: 'Contract' }
      ];
      trafficLogs.push(createTrafficLog('GET', url, { 'Accept': 'application/json' }, null, 200, jobs, true));
      return { jobs, trafficLogs };
    },
    apply: async (jobId, candidate) => {
      const url = `https://www.experisjobs.us/api/apply`;
      const trafficLogs = [];
      const payload = {
        job_id: jobId,
        name: candidate.name,
        email: candidate.email,
        phone: candidate.phone,
        skills: candidate.skills
      };
      trafficLogs.push(createTrafficLog('POST', url, { 'Content-Type': 'application/json' }, payload, 200, {
        success: true,
        candidateProfileCreated: true,
        applicationLogged: true,
        trackingNumber: 'EXP-' + Math.floor(Math.random() * 777777)
      }, true));
      return { success: true, trafficLogs };
    }
  }
};

module.exports = apiClients;
