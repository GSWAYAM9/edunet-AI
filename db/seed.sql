-- Sample catalogue data so every module has content on day one.
-- All schools, vendors and figures below are illustrative placeholders —
-- replace them with real listings before going live.

INSERT INTO jobs (title, category, subject, school_name, country, city, board, salary, accommodation, experience_min, description) VALUES
('Principal – K-12 International School', 'principal', NULL, 'Al Noor International Academy', 'United Arab Emirates', 'Dubai', 'CBSE', 'AED 38,000 – 45,000 / month', true, 12, 'Lead a 2,400-student CBSE school. Furnished family accommodation, annual flights, medical insurance and children''s tuition included. KHDA experience preferred.'),
('Vice Principal (Academics)', 'vice-principal', NULL, 'Emirates Heritage School', 'United Arab Emirates', 'Abu Dhabi', 'British (IGCSE)', 'AED 26,000 / month', true, 8, 'Oversee curriculum, assessment and teacher development for Key Stages 3–5. Shared accommodation allowance provided.'),
('PGT Mathematics', 'teacher', 'Mathematics', 'Greenfield Public School', 'India', 'Delhi', 'CBSE', '₹75,000 – ₹95,000 / month', false, 5, 'Teach Classes 11–12 Mathematics with JEE orientation. Strong board-result record required.'),
('TGT Mathematics', 'teacher', 'Mathematics', 'Sunrise Vidyalaya', 'India', 'Bengaluru', 'CBSE', '₹45,000 – ₹60,000 / month', false, 3, 'Classes 6–10 Mathematics. Experience with activity-based learning and smart classrooms is a plus.'),
('Physics Teacher – IB Diploma', 'teacher', 'Physics', 'Lakeside International School', 'Singapore', 'Singapore', 'IB', 'SGD 7,500 / month', true, 4, 'IBDP Physics HL/SL. IB training certificate required. Relocation and housing support.'),
('Head of Primary', 'vice-principal', NULL, 'Doha Pearl School', 'Qatar', 'Doha', 'British (IGCSE)', 'QAR 24,000 / month', true, 7, 'Lead the primary phase (Years 1–6), 60 staff. Tax-free salary, housing and transport.'),
('Principal – Senior Secondary', 'principal', NULL, 'Himalayan Heights School', 'India', 'Dehradun', 'ICSE', '₹30 – ₹36 LPA', true, 15, 'Residential school, 900 boarders. On-campus bungalow provided.'),
('Chemistry Teacher (NEET focus)', 'teacher', 'Chemistry', 'Vidya Niketan Senior School', 'India', 'Jaipur', 'CBSE', '₹60,000 – ₹80,000 / month', false, 4, 'Classes 11–12 Chemistry with integrated NEET coaching.'),
('School Administrator', 'administrative', NULL, 'Oakridge Global School', 'India', 'Hyderabad', 'IB', '₹55,000 / month', false, 5, 'Manage admissions office, fee operations and compliance documentation.'),
('English Teacher – Secondary', 'teacher', 'English', 'Muscat International Academy', 'Oman', 'Muscat', 'CBSE', 'OMR 650 / month', true, 3, 'Classes 6–10 English. Single accommodation and annual air ticket.'),
('Admissions Manager', 'administrative', NULL, 'Kingsway International School', 'United Kingdom', 'London', 'British (IGCSE)', '£42,000 / year', false, 6, 'Own the admissions funnel for international families; CRM experience required.'),
('Computer Science & AI Teacher', 'teacher', 'Computer Science', 'Riverdale Academy', 'India', 'Pune', 'CBSE', '₹55,000 – ₹70,000 / month', false, 2, 'Teach CS and the CBSE AI curriculum (Classes 6–12). Python and robotics lab experience valued.');

INSERT INTO vendor_listings (company, category, title, description, price_range, country, rating) VALUES
('EduSuite Cloud', 'School ERP', 'EduSuite ERP – All-in-one school management', 'Admissions, fees, attendance, HR, transport and report cards. Parent app included. CBSE/ICSE report formats.', '₹40 – ₹70 per student / year', 'India', 4.6),
('CampusPro Systems', 'School ERP', 'CampusPro – Enterprise ERP for school groups', 'Multi-branch dashboards, biometric attendance integration, payroll and GPS bus tracking.', '₹90 per student / year', 'India', 4.4),
('Skolaris', 'School ERP', 'Skolaris International', 'Built for IB and IGCSE schools: MYP/DP grading, multi-currency fees, Arabic UI.', '$4 per student / year', 'United Arab Emirates', 4.7),
('BrightBoard Interactive', 'Smart Classroom', '86" Interactive Flat Panel', '4K touch panel with built-in Android, whiteboard software and 3-year onsite warranty.', '₹1.4 – ₹1.9 lakh / unit', 'India', 4.5),
('LabWorks Scientific', 'Lab Equipment', 'Complete Physics, Chemistry & Biology Lab Setup', 'CBSE-compliant lab kits, installation and teacher orientation.', '₹6 – ₹12 lakh / school', 'India', 4.3),
('RoboMinds STEM', 'STEM & Robotics', 'AI & Robotics Lab (ATL compatible)', 'Atal Tinkering Lab–ready kits, curriculum for Classes 6–12 and trainer support.', '₹8 – ₹20 lakh / lab', 'India', 4.8),
('ComfortDesk Furniture', 'Furniture', 'Ergonomic Classroom Furniture', 'Height-appropriate desks and chairs for primary and secondary classrooms.', '₹3,500 – ₹6,000 / set', 'India', 4.2),
('SmartWear Uniforms', 'Uniforms', 'School Uniforms & Sportswear', 'Custom uniforms, online parent ordering and doorstep delivery.', '₹1,200 – ₹2,500 / set', 'India', 4.1),
('SafeRide Fleet', 'Transport', 'School Bus Leasing with GPS', 'AC buses, trained drivers, female attendants and live GPS for parents.', 'Quote on request', 'India', 4.4),
('ReadWell Library Systems', 'Library', 'Digital Library & e-Books Platform', 'RFID library management plus 20,000 curated e-books for K-12.', '₹1.5 lakh / year', 'India', 4.5),
('SecureCampus', 'Security', 'CCTV, Visitor Management & Access Control', 'AI-enabled CCTV, gate passes and RFID student attendance at entry.', '₹4 – ₹10 lakh / campus', 'India', 4.3),
('LearnSphere LMS', 'Learning Platform', 'LearnSphere – LMS with AI grading', 'Assignments, online tests and AI-assisted grading integrated with Google Workspace.', '$2 per student / year', 'Singapore', 4.6),
('NutriMeal Catering', 'Cafeteria', 'Healthy School Meal Programmes', 'FSSAI-certified kitchens and dietician-planned menus.', '₹60 – ₹110 / meal', 'India', 4.0),
('SolarSchool Energy', 'Infrastructure', 'Rooftop Solar for Schools', 'Zero-capex solar with PPA model; cut electricity bills by up to 40%.', 'Zero capex (PPA)', 'India', 4.5);

INSERT INTO exams (title, category, grades, grade_min, grade_max, organizer, exam_date, fee, mode, description) VALUES
('Young Space Explorers Challenge', 'Space Science', '5-10', 5, 10, 'Space Education Foundation', CURRENT_DATE + 45, '₹250', 'Online', 'Astronomy, rockets and satellites. Top scorers win a space-centre visit.'),
('National Astronomy Olympiad (Stage 1)', 'Space Science', '8-12', 8, 12, 'Astronomy Society of India (sample)', CURRENT_DATE + 70, '₹300', 'Offline', 'Qualifier for the national astronomy camp.'),
('AI Young Innovators Hackathon', 'AI', '8-12', 8, 12, 'Principals Connect AI', CURRENT_DATE + 30, 'Free', 'Online', 'Teams of 3 build an AI solution for a school problem. Mentors provided.'),
('Junior AI Literacy Test', 'AI', '5-8', 5, 8, 'Nilaa AI', CURRENT_DATE + 25, '₹150', 'Online', 'Concepts of AI, data and responsible technology for middle school.'),
('International Mathematics Olympiad (school level)', 'Mathematics', '1-12', 1, 12, 'Olympiad Foundation (sample)', CURRENT_DATE + 60, '₹200', 'Offline', 'Two-level olympiad with international rankings.'),
('Mental Maths Speed Challenge', 'Mathematics', '3-8', 3, 8, 'Go4Guru', CURRENT_DATE + 20, '₹100', 'Online', 'Timed arithmetic and reasoning challenge.'),
('National Science Talent Test', 'Science', '6-10', 6, 10, 'Science Talent Board (sample)', CURRENT_DATE + 55, '₹250', 'Offline', 'Physics, chemistry, biology and reasoning.'),
('Junior Science Olympiad', 'Olympiad', '8-10', 8, 10, 'Olympiad Foundation (sample)', CURRENT_DATE + 80, '₹200', 'Offline', 'Integrated science olympiad with a national round.'),
('Green Earth Science Fair', 'Science', '6-12', 6, 12, 'Eco Schools Network', CURRENT_DATE + 40, 'Free', 'Hybrid', 'Project-based sustainability fair; finalists present in person.'),
('Merit Scholarship Test 2027', 'Scholarship', '8-12', 8, 12, 'Principals Connect AI Trust', CURRENT_DATE + 35, 'Free', 'Online', 'Scholarships covering up to 100% tuition for meritorious students.'),
('Girls in STEM Scholarship', 'Scholarship', '9-12', 9, 12, 'STEM for Her Foundation', CURRENT_DATE + 50, 'Free', 'Online', 'Scholarships and mentorship for girls pursuing STEM.'),
('English Olympiad', 'Olympiad', '1-10', 1, 10, 'Olympiad Foundation (sample)', CURRENT_DATE + 65, '₹200', 'Offline', 'Grammar, vocabulary and comprehension.');

INSERT INTO tours (title, destination, region, duration_days, price_per_student, min_group, grades, highlights, description) VALUES
('NASA Space Center Expedition', 'Houston & Orlando, USA', 'USA', 10, '₹3.6 – ₹4.2 lakh', 20, '7-12', 'Johnson Space Center, Kennedy Space Center, astronaut interaction, shuttle launch site', 'Visa assistance, flights, 3-star hotels, meals, insurance and two teacher escorts per 15 students.'),
('ISRO Space Science Tour', 'Sriharikota & Bengaluru, India', 'India', 5, '₹28,000 – ₹35,000', 25, '6-12', 'Satish Dhawan Space Centre viewing gallery, Visvesvaraya Museum, planetarium', 'Rail/flight, hotel, meals and guided science sessions. Launch viewing subject to schedule.'),
('European Science & Heritage Tour', 'Switzerland, France & Italy', 'Europe', 12, '₹3.2 – ₹3.8 lakh', 20, '8-12', 'CERN visit, Paris science museum, Swiss Alps, Rome', 'Schengen visa support, guided tours and all transfers.'),
('UK University Discovery Tour', 'London, Oxford & Cambridge, UK', 'Europe', 8, '₹2.6 – ₹3 lakh', 15, '9-12', 'University campus tours, admissions talks, Science Museum', 'Ideal for students considering study abroad.'),
('Singapore STEM & Innovation Tour', 'Singapore', 'Asia', 6, '₹1.4 – ₹1.7 lakh', 20, '6-12', 'Science Centre, Gardens by the Bay, NUS campus, Marina Barrage', 'Hands-on STEM workshops and cultural programme.'),
('Japan Robotics & Culture Tour', 'Tokyo & Kyoto, Japan', 'Asia', 9, '₹2.8 – ₹3.3 lakh', 20, '8-12', 'Miraikan museum, robotics labs, school visit, Kyoto temples', 'Includes a day of classes at a partner Japanese school.'),
('Student Exchange – Australia', 'Melbourne, Australia', 'Exchange', 21, '₹3.5 lakh', 10, '9-11', 'Homestay, partner-school classes, Great Ocean Road', 'Three-week reciprocal exchange with a partner school.'),
('Himalayan Geography Field Trip', 'Dehradun & Mussoorie, India', 'India', 4, '₹14,000', 30, '6-10', 'Forest Research Institute, Survey of India, nature trails', 'Budget-friendly domestic field trip.');

INSERT INTO trainings (title, provider, audience, format, duration, certification, price, description) VALUES
('AI for School Leaders', 'Principals Connect AI Academy', 'Principals', 'Online', '4 weeks', true, '₹6,000', 'Use AI for admissions, timetabling, analytics and parent communication.'),
('NEP 2020 Implementation Masterclass', 'Leadership Institute (sample)', 'Principals', 'Hybrid', '3 days', true, '₹8,500', 'Competency-based learning, holistic report cards and the 5+3+3+4 structure.'),
('Teaching with AI Tools', 'Nilaa AI', 'Teachers', 'Online', '2 weeks', true, '₹2,500', 'Lesson planning, question generation and feedback with AI.'),
('Classroom Management Essentials', 'Go4Guru', 'Teachers', 'Online', '10 hours', true, '₹1,500', 'Practical techniques for engagement and behaviour management.'),
('IB Category 1 Workshop Prep', 'International Educators Forum', 'Teachers', 'In-person', '2 days', true, '₹12,000', 'Preparation for IB-authorised category 1 workshops.'),
('Financial Management for Schools', 'Principals Connect AI Academy', 'Admin staff', 'Online', '3 weeks', true, '₹4,000', 'Budgeting, fee structuring and audits for school administrators.'),
('Child Safety & POCSO Compliance', 'SafeSchools Council', 'Principals', 'Online', '1 day', true, 'Free', 'Mandatory safeguarding policies and procedures.'),
('Inclusive Education & Special Needs', 'Inclusion India (sample)', 'Teachers', 'Hybrid', '5 days', true, '₹5,500', 'Identifying learning differences and adapting instruction.');

INSERT INTO universities (name, country, programs, intake, tuition, ranking, description) VALUES
('University of Toronto', 'Canada', 'Engineering, Computer Science, Life Sciences, Commerce', 'September', 'Approx. CAD 60,000 / year (indicative)', 'Top 30 globally', 'Strong research university; co-op options in several programmes.'),
('University of Melbourne', 'Australia', 'Science, Commerce, Design, Biomedicine', 'February, July', 'Approx. AUD 45,000 / year (indicative)', 'Top 40 globally', 'Broad undergraduate degrees with specialisation later.'),
('Technical University of Munich', 'Germany', 'Engineering, Informatics, Natural Sciences', 'October', 'Low tuition (check current fees)', 'Top 30 globally', 'Leading technical university; many English-taught master''s.'),
('National University of Singapore', 'Singapore', 'Computing, Engineering, Business, Medicine', 'August', 'Approx. SGD 38,000 / year (indicative)', 'Top 10 globally', 'Asia''s top-ranked university with tuition grant schemes.'),
('University of Manchester', 'United Kingdom', 'Engineering, Computer Science, Business, Life Sciences', 'September', 'Approx. £28,000 / year (indicative)', 'Top 40 globally', 'Russell Group university with large international community.'),
('Purdue University', 'United States', 'Engineering, Aviation, Computer Science, Agriculture', 'August, January', 'Approx. USD 30,000 / year (indicative)', 'Top 100 globally', 'Renowned for engineering and aerospace.'),
('University College Dublin', 'Ireland', 'Business, Computer Science, Engineering, Medicine', 'September', 'Approx. €25,000 / year (indicative)', 'Top 200 globally', 'Post-study work options in Ireland''s tech hub.'),
('University of Auckland', 'New Zealand', 'Engineering, Science, Business, Arts', 'February, July', 'Approx. NZD 45,000 / year (indicative)', 'Top 100 globally', 'New Zealand''s highest-ranked university.');

INSERT INTO partnerships (school_name, country, kind, grades, description) VALUES
('Maple Grove Secondary School', 'Canada', 'Sister School', '6-10', 'Seeking an Indian CBSE sister school for joint climate projects and virtual classrooms.'),
('Sakura International School', 'Japan', 'Student Exchange', '9-11', 'Two-week reciprocal exchange with homestays. Looking for 2 partner schools in India.'),
('St. Brendan''s College', 'Ireland', 'Cultural Exchange', '7-12', 'Year-long pen-pal programme culminating in a cultural festival exchange.'),
('Nairobi Academy', 'Kenya', 'Teacher Exchange', 'All', 'One-term teacher exchange for STEM teachers.'),
('Gulf Pearl School', 'United Arab Emirates', 'Joint Project', '8-12', 'Joint Model UN and robotics league with schools in South Asia.'),
('Copenhagen International School (sample)', 'Denmark', 'Sister School', '1-8', 'Sustainability-focused sister-school partnership with shared curriculum units.');

INSERT INTO events (title, kind, starts_at, location, organizer, description) VALUES
('Global Principals Summit 2027', 'Conference', now() + interval '40 days', 'Dubai, UAE', 'Principals Connect AI', 'Two-day summit on leadership, AI and international education. 500+ school leaders.'),
('AI in the Classroom – Live Demo', 'Webinar', now() + interval '6 days', 'Online', 'Nilaa AI', 'See AI teachers, auto-grading and personalised practice in action.'),
('NEP 2020: One Year of Holistic Report Cards', 'Webinar', now() + interval '12 days', 'Online', 'Principals Connect AI Academy', 'Panel of principals sharing implementation lessons.'),
('School Finance & Fee Planning Workshop', 'Workshop', now() + interval '20 days', 'Mumbai, India', 'Principals Connect AI Academy', 'Hands-on budgeting workshop for principals and bursars.'),
('International Admissions Fair', 'Conference', now() + interval '55 days', 'Singapore', 'Global Education Expo (sample)', 'Meet universities and international school groups.'),
('Building a STEM Lab on a Budget', 'Workshop', now() + interval '16 days', 'Online', 'RoboMinds STEM', 'Planning, procurement and curriculum for a school STEM lab.');
