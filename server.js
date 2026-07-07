const express = require('express');
const multer = require('multer');
const path = require('path');
const apiClients = require('./api-clients');

const app = express();
const PORT = process.env.PORT || 3000;

// Enable JSON and URL-encoded body parsing
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve static assets from 'public' folder
app.use(express.static(path.join(__dirname, 'public')));

// Configure multer for optional resume file uploads
const storage = multer.memoryStorage();
const upload = multer({ storage: storage }).single('resume');

// 1. Endpoint to retrieve prefilled candidate profiles
app.get('/api/profiles', (req, res) => {
  const profiles = [
    {
      id: 'net-developer',
      title: '.NET Developer',
      name: 'Alexander Pierce',
      email: 'alex.pierce.dotnet@example.com',
      phone: '+1 (555) 382-9104',
      summary: 'Results-driven .NET Developer with 5+ years of experience designing, building, and deploying enterprise-grade cloud applications. Proficient in ASP.NET Core, C#, Entity Framework Core, Microservices, and Microsoft Azure.',
      skills: ['C#', '.NET Core', 'ASP.NET MVC', 'WebAPI', 'Entity Framework', 'Azure', 'SQL Server', 'REST APIs', 'Docker', 'CI/CD'],
      experience: [
        {
          company: 'CloudScale Technologies',
          role: 'Senior Software Engineer (.NET)',
          start: '2023-03',
          end: 'Present',
          description: 'Architected and built scalable microservices using .NET 8 and Azure Service Bus. Improved database query times by 35% through query tuning and EF Core optimization. Mentored a team of 4 junior developers.'
        },
        {
          company: 'TekSystems (Client Services)',
          role: '.NET Developer',
          start: '2021-02',
          end: '2023-02',
          description: 'Developed and maintained ASP.NET WebAPI integrations for logistics systems. Integrated third-party shipping REST APIs and configured automated CI/CD pipelines in Azure DevOps.'
        }
      ],
      education: [
        {
          school: 'Indiana University',
          degree: 'Bachelor of Science',
          major: 'Computer Science',
          year: '2020'
        }
      ]
    },
    {
      id: 'fullstack-developer',
      title: 'React / Node.js Developer',
      name: 'Sophia Martinez',
      email: 'sophia.martinez.dev@example.com',
      phone: '+1 (555) 723-4512',
      summary: 'Dynamic Full Stack Developer with expertise in building responsive single-page web applications. Strong background in React, Node.js, Express, MongoDB, and Tailwind CSS. Passionate about clean code and beautiful user experiences.',
      skills: ['React', 'JavaScript (ES6+)', 'Node.js', 'Express', 'MongoDB', 'PostgreSQL', 'HTML5/CSS3', 'Tailwind CSS', 'Git', 'RESTful APIs'],
      experience: [
        {
          company: 'PixelForge Studios',
          role: 'Lead Full Stack Developer',
          start: '2022-08',
          end: 'Present',
          description: 'Led development of client-facing project dashboards using React and Express. Reduced application loading times by 40% using code-splitting and asset optimization. Handled backend REST endpoints and MongoDB aggregation pipelines.'
        }
      ],
      education: [
        {
          school: 'Rutgers University',
          degree: 'Bachelor of Science',
          major: 'Information Technology',
          year: '2021'
        }
      ]
    }
  ];
  res.json(profiles);
});

// 2. Endpoint to search jobs across target platforms
app.get('/api/jobs', async (req, res) => {
  const { source, keyword } = req.query;
  
  if (!source || !apiClients[source]) {
    return res.status(400).json({ error: `Valid 'source' query parameter is required. Choose from: ${Object.keys(apiClients).join(', ')}` });
  }

  try {
    const client = apiClients[source];
    const result = await client.search(keyword);
    res.json({
      platform: client.name,
      jobs: result.jobs,
      trafficLogs: result.trafficLogs
    });
  } catch (error) {
    res.status(500).json({ error: `Failed to search jobs on ${source}: ${error.message}` });
  }
});

// 3. Endpoint to submit a candidate application (API-only trigger)
app.post('/api/apply', upload, async (req, res) => {
  const { source, jobId, candidateData } = req.body;

  if (!source || !apiClients[source]) {
    return res.status(400).json({ error: `Valid 'source' is required.` });
  }
  if (!jobId) {
    return res.status(400).json({ error: `Parameter 'jobId' is required.` });
  }

  let candidate = {};
  try {
    candidate = typeof candidateData === 'string' ? JSON.parse(candidateData) : candidateData;
  } catch (e) {
    return res.status(400).json({ error: 'Invalid candidateData JSON format.' });
  }

  try {
    const client = apiClients[source];
    const resumeBuffer = req.file ? req.file.buffer : Buffer.from('PDF_RESUME_BINARY_MOCK_DATA');
    const resumeFilename = req.file ? req.file.originalname : 'resume_ Alexander_Pierce.pdf';

    const result = await client.apply(jobId, candidate, resumeBuffer, resumeFilename);
    
    res.json({
      success: result.success,
      platform: client.name,
      trafficLogs: result.trafficLogs
    });
  } catch (error) {
    res.status(500).json({ error: `Failed to apply for job on ${source}: ${error.message}` });
  }
});

app.listen(PORT, () => {
  console.log(`AutoApplier REST Server running at http://localhost:${PORT}`);
});
