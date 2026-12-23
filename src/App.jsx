import { useEffect, useState } from 'react'
import './App.css'

const initialProjects = [
  {
    title: 'YouTube Manager Backend',
    category: 'Backend',
    description: 'A Python backend that manages YouTube data, workflows and persistent records.',
    tech: ['Python', 'FastAPI', 'MongoDB'],
  },
  {
    title: 'AI Voice Summarizer',
    category: 'AI',
    description: 'An AI tool that converts spoken or recorded content into concise summaries.',
    tech: ['Python', 'AI', 'Voice'],
  },
  {
    title: 'Jarvis Voice Assistant',
    category: 'AI',
    description: 'A voice-controlled assistant built for automation and everyday digital tasks.',
    tech: ['Python', 'Automation'],
  },
  {
    title: 'Smart Waste Management',
    category: 'Full Stack',
    description: 'A digital platform designed to improve waste collection and management processes.',
    tech: ['Python', 'MySQL', 'React'],
  },
  {
    title: 'Jagdamba Kirana Store',
    category: 'Full Stack',
    description: 'A complete retail management application for products, billing and store operations.',
    tech: ['React', 'Python', 'MySQL'],
  },
  {
    title: 'Mr. Kulhad',
    category: 'Full Stack',
    description: 'A branded café website experience for menu discovery and customer engagement.',
    tech: ['React', 'JavaScript'],
  },
]

const skills = [
  ['Languages', ['Python', 'JavaScript', 'C']],
  ['Backend', ['FastAPI', 'REST APIs', 'JWT Authentication']],
  ['Databases', ['MySQL', 'MongoDB']],
  ['Frontend', ['React', 'HTML', 'CSS']],
  ['AI & Automation', ['Machine Learning', 'MCP', 'Voice Tools']],
  ['Tools', ['Git', 'GitHub', 'Postman', 'VS Code']],
]

const currentYear = new Date().getFullYear()

function App() {
  const [menuOpen, setMenuOpen] = useState(false)
  const [activeSection, setActiveSection] = useState('home')
  const [filter, setFilter] = useState('All')
  const [formStatus, setFormStatus] = useState('')
  const [isAdmin, setIsAdmin] = useState(window.location.hash === '#admin')
  const [adminToken, setAdminToken] = useState('')
  const [adminStatus, setAdminStatus] = useState('')
  const [adminMessages, setAdminMessages] = useState([])
  const [messageTotal, setMessageTotal] = useState(0)
  const [adminTab, setAdminTab] = useState('messages')
  const [showForgot, setShowForgot] = useState(false)
  const [content, setContent] = useState({ experience: [], education: [], projects: [] })
  const [currentAdmin, setCurrentAdmin] = useState({ username: '', role: '' })
  const [adminAccounts, setAdminAccounts] = useState([])
  const [adminAccountLimit, setAdminAccountLimit] = useState(3)

  useEffect(() => {
    fetch('/api/content')
      .then((response) => response.ok ? response.json() : null)
      .then((data) => {
        if (data) setContent(data)
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    const onHashChange = () => setIsAdmin(window.location.hash === '#admin')
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.find((entry) => entry.isIntersecting)
        if (visible) setActiveSection(visible.target.id)
      },
      { rootMargin: '-35% 0px -55% 0px' },
    )

    document.querySelectorAll('main section[id]').forEach((section) => observer.observe(section))
    return () => observer.disconnect()
  }, [])

  async function loadAdminMessages(token) {
    const response = await fetch('/api/admin/messages', {
      headers: { Authorization: `Bearer ${token}` },
    })
    if (!response.ok) throw new Error('Unable to load messages')
    const data = await response.json()
    setAdminMessages(data.messages)
    setMessageTotal(data.total)
  }

  async function loginAdmin(event) {
    event.preventDefault()
    setAdminStatus('Signing in...')
    const form = new FormData(event.currentTarget)
    try {
      const response = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.fromEntries(form.entries())),
      })
      if (!response.ok) throw new Error('Invalid username or password')
      const data = await response.json()
      setAdminToken(data.token)
      setCurrentAdmin({ username: data.username, role: data.role })
      await loadAdminMessages(data.token)
      if (data.role === 'owner') await loadAdminAccounts(data.token)
      setAdminStatus('')
    } catch (error) {
      setAdminStatus(error.message)
    }
  }

  async function deleteAdminMessage(messageId) {
    if (!window.confirm('Delete this message?')) return
    const response = await fetch(`/api/admin/messages/${messageId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` },
    })
    if (response.ok) {
      await loadAdminMessages(adminToken)
    } else {
      setAdminStatus('Could not delete the message.')
    }
  }

  async function loadAdminAccounts(token) {
    const response = await fetch('/api/admin/accounts', {
      headers: { Authorization: `Bearer ${token}` },
    })
    if (!response.ok) return
    const data = await response.json()
    setAdminAccounts(data.accounts)
    setAdminAccountLimit(data.limit)
  }

  async function createAdminAccount(event) {
    event.preventDefault()
    setAdminStatus('Creating admin...')
    const form = new FormData(event.currentTarget)
    const payload = Object.fromEntries(form.entries())
    const response = await fetch('/api/admin/accounts', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify(payload),
    })
    const data = await response.json()
    if (!response.ok) {
      setAdminStatus(data.error || 'Could not create admin')
      return
    }
    event.currentTarget.reset()
    setAdminStatus('Admin account created.')
    await loadAdminAccounts(adminToken)
  }

  async function deleteAdminAccount(accountId) {
    if (!window.confirm('Delete this admin account?')) return
    const response = await fetch(`/api/admin/accounts/${accountId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` },
    })
    if (response.ok) {
      setAdminStatus('Admin account deleted.')
      await loadAdminAccounts(adminToken)
    } else {
      const data = await response.json()
      setAdminStatus(data.error || 'Could not delete admin')
    }
  }

  async function forgotPassword(event) {
    event.preventDefault()
    setAdminStatus('Resetting password...')
    const form = new FormData(event.currentTarget)
    const payload = Object.fromEntries(form.entries())
    try {
      const response = await fetch('/api/admin/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const contentType = response.headers.get('content-type') || ''
      const data = contentType.includes('application/json')
        ? await response.json()
        : null
      if (!data) {
        throw new Error('API server is unavailable. Restart the website and try again.')
      }
      if (!response.ok) throw new Error(data.error || 'Password reset failed')
      setAdminStatus('Password reset successfully. Please sign in.')
      setShowForgot(false)
    } catch (error) {
      setAdminStatus(error.message)
    }
  }

  async function changeCredentials(event) {
    event.preventDefault()
    setAdminStatus('Saving credentials...')
    const form = new FormData(event.currentTarget)
    const payload = Object.fromEntries(form.entries())
    const response = await fetch('/api/admin/credentials', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify(payload),
    })
    const contentType = response.headers.get('content-type') || ''
    const data = contentType.includes('application/json')
      ? await response.json()
      : { error: 'Credential update service is unavailable.' }
    if (!response.ok) {
      setAdminStatus(data.error || 'Could not change credentials')
      return
    }
    setAdminStatus('Credentials changed. Please sign in again.')
    setAdminToken('')
    setCurrentAdmin({ username: '', role: '' })
  }

  async function saveContent(event, section, itemId = null) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const payload = Object.fromEntries(form.entries())
    payload.tech = payload.tech ? payload.tech.split(',').map((item) => item.trim()).filter(Boolean) : []
    payload.skills = payload.skills ? payload.skills.split(',').map((item) => item.trim()).filter(Boolean) : []
    const response = await fetch(`/api/admin/content/${section}${itemId ? `/${itemId}` : ''}`, {
      method: itemId ? 'PUT' : 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify(payload),
    })
    if (!response.ok) {
      const data = await response.json()
      setAdminStatus(data.error || 'Could not save content')
      return
    }
    event.currentTarget.reset()
    await loadAdminContent()
  }

  async function loadAdminContent() {
    const response = await fetch('/api/content')
    if (response.ok) setContent(await response.json())
  }

  async function deleteContent(section, itemId) {
    if (!window.confirm('Delete this entry?')) return
    const response = await fetch(`/api/admin/content/${section}/${itemId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` },
    })
    if (response.ok) await loadAdminContent()
  }

  async function submitContact(event) {
    event.preventDefault()
    setFormStatus('Sending...')
    const form = new FormData(event.currentTarget)
    const payload = Object.fromEntries(form.entries())

    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!response.ok) throw new Error('Request failed')
      setFormStatus('Message sent successfully.')
      event.currentTarget.reset()
    } catch {
      const subject = encodeURIComponent(`Portfolio inquiry from ${payload.name}`)
      const body = encodeURIComponent(`Name: ${payload.name}\nEmail: ${payload.email}\n\n${payload.message}`)
      setFormStatus('Opening your email application...')
      window.location.href = `mailto:sharmanamah2005@gmail.com?subject=${subject}&body=${body}`
    }
  }

  const visibleProjects = filter === 'All'
    ? (content.projects.length ? content.projects : initialProjects)
    : (content.projects.length ? content.projects : initialProjects).filter((project) => project.category === filter)

  if (isAdmin) {
    return (
      <main className="admin-page">
        <section className="admin-shell">
          <div className="admin-brand">
            <a className="logo" href="#home">N<span>.</span></a>
            <a className="admin-back" href="#home">← Back to portfolio</a>
          </div>

          {!adminToken ? (
            showForgot ? (
              <form className="admin-login" onSubmit={forgotPassword}>
                <span className="section-label">ACCOUNT RECOVERY</span>
                <h1>Forgot Password</h1>
                <p>Reset your password using the recovery key configured for this portfolio.</p>
                <label>Username<input name="username" required /></label>
                <label>Recovery Key<input name="recovery_key" type="password" required /></label>
                <label>New Password<input name="new_password" type="password" minLength="8" required /></label>
                <button className="button primary" type="submit">Reset Password</button>
                <button className="forgot-link" type="button" onClick={() => { setShowForgot(false); setAdminStatus('') }}>← Back to login</button>
                <p className="admin-status" role="status">{adminStatus}</p>
              </form>
            ) : (
              <form className="admin-login" onSubmit={loginAdmin}>
                <span className="section-label">PRIVATE AREA</span>
                <h1>Admin Login</h1>
                <p>Sign in to manage this portfolio.</p>
                <label>Username<input name="username" required autoComplete="username" /></label>
                <label>Password<input name="password" type="password" required autoComplete="current-password" /></label>
                <button className="button primary" type="submit">Sign In <span>↗</span></button>
                <button className="forgot-link" type="button" onClick={() => { setShowForgot(true); setAdminStatus('') }}>Forgot password?</button>
                <p className="admin-status" role="status">{adminStatus}</p>
              </form>
            )
          ) : (
            <div className="admin-dashboard">
              <div className="admin-heading">
                <div><span className="section-label">DASHBOARD</span><h1>Portfolio Manager</h1></div>
                <button className="button secondary" type="button" onClick={() => { setAdminToken(''); setAdminMessages([]); setCurrentAdmin({ username: '', role: '' }); setAdminAccounts([]) }}>Sign Out</button>
              </div>
              <div className="admin-tabs">
                {['messages', 'experience', 'education', 'projects', 'credentials', ...(currentAdmin.role === 'owner' ? ['accounts'] : [])].map((tab) => (
                  <button type="button" className={adminTab === tab ? 'active' : ''} key={tab} onClick={() => setAdminTab(tab)}>
                    {tab.charAt(0).toUpperCase() + tab.slice(1)}
                  </button>
                ))}
              </div>

              {adminTab === 'messages' && (
                <>
                  <div className="admin-stats">
                    <article><span>Total Messages</span><strong>{messageTotal}</strong></article>
                    <article><span>Current View</span><strong>{adminMessages.length}</strong></article>
                  </div>
                  <div className="admin-message-list">
                    {adminMessages.length === 0 ? <div className="admin-empty">No contact messages yet.</div> : adminMessages.map((message) => (
                      <article className="admin-message" key={message.id}>
                        <div><h2>{message.name}</h2><a href={`mailto:${message.email}`}>{message.email}</a></div>
                        <time>{message.created_at ? new Date(message.created_at).toLocaleString() : ''}</time>
                        <p>{message.message}</p>
                        <button type="button" onClick={() => deleteAdminMessage(message.id)}>Delete</button>
                      </article>
                    ))}
                  </div>
                </>
              )}

              {adminTab === 'experience' && (
                <div className="admin-content-grid">
                  <form className="admin-editor" onSubmit={(event) => saveContent(event, 'experience')}>
                    <h2>Add Experience</h2>
                    <label>Period<input name="period" required placeholder="Oct 2026 — Present" /></label>
                    <label>Role<input name="title" required placeholder="Back End Developer" /></label>
                    <label>Company<input name="organization" required placeholder="AURIXAI SOFTWARE COMPANY" /></label>
                    <label>Description<textarea name="description" rows="4" /></label>
                    <label>Skills<input name="skills" placeholder="Python, REST APIs" /></label>
                    <button className="button primary" type="submit">Add Experience</button>
                  </form>
                  <div className="admin-entry-list">{content.experience.map((item) => (
                    <article key={item.id}><div><h3>{item.title}</h3><p>{item.organization} · {item.period}</p></div><button type="button" onClick={() => deleteContent('experience', item.id)}>Delete</button></article>
                  ))}</div>
                </div>
              )}

              {adminTab === 'education' && (
                <div className="admin-content-grid">
                  <form className="admin-editor" onSubmit={(event) => saveContent(event, 'education')}>
                    <h2>Add Education</h2>
                    <label>Period<input name="period" required placeholder="2023 — Present" /></label>
                    <label>Degree<input name="degree" required placeholder="Bachelor of Computer Applications" /></label>
                    <label>Institution<input name="institution" required placeholder="Suresh Gyan Vihar University" /></label>
                    <label>Description<textarea name="description" rows="4" /></label>
                    <button className="button primary" type="submit">Add Education</button>
                  </form>
                  <div className="admin-entry-list">{content.education.map((item) => (
                    <article key={item.id}><div><h3>{item.degree}</h3><p>{item.institution} · {item.period}</p></div><button type="button" onClick={() => deleteContent('education', item.id)}>Delete</button></article>
                  ))}</div>
                </div>
              )}

              {adminTab === 'projects' && (
                <div className="admin-content-grid">
                  <form className="admin-editor" onSubmit={(event) => saveContent(event, 'projects')}>
                    <h2>Add Project</h2>
                    <label>Title<input name="title" required placeholder="Project name" /></label>
                    <label>Category<input name="category" required placeholder="Backend / AI / Full Stack" /></label>
                    <label>Description<textarea name="description" rows="4" required /></label>
                    <label>Technologies<input name="tech" placeholder="Python, FastAPI, MySQL" /></label>
                    <button className="button primary" type="submit">Add Project</button>
                  </form>
                  <div className="admin-entry-list">{(content.projects.length ? content.projects : initialProjects).map((item) => (
                    <article key={item.id || item.title}><div><h3>{item.title}</h3><p>{item.category}</p></div>{item.id && <button type="button" onClick={() => deleteContent('projects', item.id)}>Delete</button>}</article>
                  ))}</div>
                </div>
              )}

              {adminTab === 'credentials' && (
                <form className="admin-editor credentials-editor" onSubmit={changeCredentials}>
                  <h2>Change Username & Password</h2>
                  <label>New Username<input name="username" required minLength="3" defaultValue={currentAdmin.username} /></label>
                  <label>New Password<input name="password" type="password" required minLength="8" /></label>
                  <label>New Recovery Key<input name="recovery_key" type="password" required minLength="8" /></label>
                  <button className="button primary" type="submit">Save Credentials</button>
                  <p className="admin-status" role="status">{adminStatus}</p>
                </form>
              )}

              {adminTab === 'accounts' && currentAdmin.role === 'owner' && (
                <div className="admin-content-grid">
                  <form className="admin-editor" onSubmit={createAdminAccount}>
                    <h2>Add Admin Account</h2>
                    <p className="admin-account-limit">{adminAccounts.length} of {adminAccountLimit} admin accounts used</p>
                    <label>Username<input name="username" required minLength="3" placeholder="New admin name" /></label>
                    <label>Password<input name="password" type="password" required minLength="8" /></label>
                    <label>Recovery Key<input name="recovery_key" type="password" required minLength="8" /></label>
                    <button className="button primary" type="submit" disabled={adminAccounts.length >= adminAccountLimit}>Create Admin</button>
                    <p className="admin-status" role="status">{adminStatus}</p>
                  </form>
                  <div className="admin-entry-list">
                    {adminAccounts.map((account) => (
                      <article key={account.id}>
                        <div><h3>{account.username}</h3><p>{account.role === 'owner' ? 'Owner' : 'Admin'} · Account #{account.id}</p></div>
                        {account.role !== 'owner' && <button type="button" onClick={() => deleteAdminAccount(account.id)}>Delete</button>}
                      </article>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      </main>
    )
  }

  return (
    <>
      <header className="navbar">
        <div className="nav-shell">
          <a className="logo" href="#home" aria-label="Namah Sharma home">N<span>.</span></a>
          <nav className={menuOpen ? 'nav-links open' : 'nav-links'} aria-label="Primary navigation">
            {['home', 'about', 'skills', 'experience', 'projects', 'contact'].map((item) => (
              <a
                key={item}
                className={activeSection === item ? 'active' : ''}
                href={`#${item}`}
                onClick={() => setMenuOpen(false)}
              >
                {item.charAt(0).toUpperCase() + item.slice(1)}
              </a>
            ))}
          </nav>
          <a className="nav-cta" href="#contact">Let's Talk <span>↗</span></a>
          <button
            className="menu-toggle"
            type="button"
            aria-label="Toggle navigation"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? '✕' : '☰'}
          </button>
        </div>
      </header>

      <main>
        <section className="hero section" id="home">
          <div className="container hero-grid">
            <div className="hero-copy">
              <div className="availability"><span /> Open to Opportunities</div>
              <p className="eyebrow">Hello, I'm</p>
              <h1>Namah <strong>Sharma</strong></h1>
              <h2>Python Backend Developer</h2>
              <p className="hero-description">
                I build secure REST APIs and AI-powered tools with Python,
                FastAPI, MySQL and modern frontend technologies.
              </p>
              <div className="hero-actions">
                <a className="button primary" href="#projects">Explore My Work <span>↗</span></a>
                <a className="button secondary" href="/namah-sharma-resume.pdf" download>Download Resume <span>↓</span></a>
              </div>
              <div className="social-links">
                <a href="https://www.linkedin.com/in/namah-sharma-a089263a8/" target="_blank" rel="noreferrer">LinkedIn ↗</a>
                <a href="https://github.com/sharmanamah2005-jpg" target="_blank" rel="noreferrer">GitHub ↗</a>
                <a href="mailto:sharmanamah2005@gmail.com">Email ↗</a>
              </div>
            </div>

            <div className="profile-wrap">
              <div className="profile-card">
                <div className="profile-top"><span>MY PROFILE</span><span className="status">● AVAILABLE</span></div>
                <img src="/namah-sharma.jpeg" alt="Namah Sharma" />
                <h3>Namah Sharma</h3>
                <p>Python Backend Developer</p>
                <div className="profile-tags"><span>Python</span><span>FastAPI</span><span>MySQL</span><span>AI</span></div>
                <div className="profile-bottom"><span>Based in Jaipur, India</span><span>✦</span></div>
              </div>
              <div className="floating-card float-one">⚡ Python Developer</div>
              <div className="floating-card float-two">✦ AI Enthusiast</div>
            </div>
          </div>
        </section>

        <section className="section" id="about">
          <div className="container">
            <div className="section-heading">
              <span className="section-label">01 / ABOUT ME</span>
              <h2>Beyond Code, <strong>Building Ideas.</strong></h2>
            </div>
            <div className="about-grid">
              <div>
                <h3>Passionate about technology. Driven by curiosity.</h3>
                <p>I'm Namah Sharma, a Bachelor of Computer Applications student at Suresh Gyan Vihar University, Jaipur.</p>
                <p>I build practical backend systems with Python, REST APIs, authentication and database integrations.</p>
                <p>I am also exploring artificial intelligence and automation to create useful, intelligent applications.</p>
              </div>
              <div className="stat-grid">
                {[['BCA', 'Computer Applications'], ['Python', 'Backend Development'], ['AI', 'Automation & Tools'], ['MySQL', 'Database Systems']].map(([title, text]) => (
                  <article key={title}><span>01</span><h3>{title}</h3><p>{text}</p></article>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="section surface" id="skills">
          <div className="container">
            <div className="section-heading">
              <span className="section-label">02 / SKILLS</span>
              <h2>Tools & <strong>Technologies.</strong></h2>
            </div>
            <div className="skills-grid">
              {skills.map(([title, items]) => (
                <article className="skill-card" key={title}>
                  <h3>{title}</h3>
                  <div>{items.map((item) => <span key={item}>{item}</span>)}</div>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="section" id="experience">
          <div className="container">
            <div className="section-heading">
              <span className="section-label">03 / JOURNEY</span>
              <h2>Experience & <strong>Education.</strong></h2>
            </div>
            <div className="timeline">
              {(content.experience.length ? content.experience : [
                { id: 'experience-1', period: 'Oct 2026 — Present · Full-time · Jaipur, Rajasthan', title: 'Back End Developer', organization: 'AURIXAI SOFTWARE COMPANY', description: 'On-site', skills: [] },
                { id: 'experience-2', period: 'May 2026 — Jul 2026 · 3 mos · Internship', title: 'Python Developer', organization: 'Angara Ecommerce Pvt. Ltd.', description: 'Explored digital commerce and business operations while gaining hands-on experience with real-time industry practices, teamwork and professional workflows.', skills: ['Python', 'Artificial Intelligence'] },
              ]).map((item) => (
                <article key={item.id}>
                  <div className="timeline-dot" />
                  <div><span>{item.period}</span><h3>{item.title}</h3><p>{item.organization}</p>{item.description && <p>{item.description}</p>}<div className="timeline-skills">{(item.skills || []).map((skill) => <span key={skill}>{skill}</span>)}</div></div>
                </article>
              ))}
              {(content.education.length ? content.education : [
                { id: 'education-1', period: '2023 — Present', degree: 'Bachelor of Computer Applications', institution: 'Suresh Gyan Vihar University, Jaipur', description: '' },
              ]).map((item) => (
                <article key={item.id}>
                  <div className="timeline-dot" />
                  <div><span>{item.period}</span><h3>{item.degree}</h3><p>{item.institution}</p>{item.description && <p>{item.description}</p>}</div>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="section surface" id="projects">
          <div className="container">
            <div className="section-heading projects-heading">
              <div><span className="section-label">04 / PROJECTS</span><h2>Selected <strong>Work.</strong></h2></div>
              <div className="filters">
                {['All', 'Backend', 'AI', 'Full Stack'].map((item) => (
                  <button className={filter === item ? 'active' : ''} type="button" key={item} onClick={() => setFilter(item)}>{item}</button>
                ))}
              </div>
            </div>
            <div className="project-grid">
              {visibleProjects.map((project, index) => (
                <article className="project-card" key={project.title}>
                  <div className="project-number">0{index + 1}</div>
                  <span className="project-category">{project.category}</span>
                  <h3>{project.title}</h3>
                  <p>{project.description}</p>
                  <div className="project-tech">{project.tech.map((item) => <span key={item}>{item}</span>)}</div>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="section" id="contact">
          <div className="container contact-grid">
            <div className="contact-copy">
              <span className="section-label">05 / CONTACT</span>
              <h2>Have a project? <strong>Let's talk.</strong></h2>
              <p>I'm open to internships, collaborations and backend development opportunities.</p>
              <a href="mailto:sharmanamah2005@gmail.com">sharmanamah2005@gmail.com ↗</a>
            </div>
            <form className="contact-form" onSubmit={submitContact}>
              <label>Name<input name="name" required placeholder="Your name" /></label>
              <label>Email<input name="email" type="email" required placeholder="you@example.com" /></label>
              <label>Message<textarea name="message" required rows="5" placeholder="Tell me about your project..." /></label>
              <button className="button primary" type="submit">Send Message <span>↗</span></button>
              <p className="form-status" role="status">{formStatus}</p>
            </form>
          </div>
        </section>
      </main>

      <footer>
        <div className="container footer-shell">
          <a className="logo" href="#home">N<span>.</span></a>
          <p>© {currentYear} Namah Sharma</p>
          <a className="footer-admin" href="#admin">Admin</a>
        </div>
      </footer>
    </>
  )
}

export default App
