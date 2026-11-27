# Flows

## User Request Flow

```text
User action in page/component
  -> Zustand store action or service wrapper
  -> Axios request to /api/*
  -> Vite dev proxy to Express
  -> Express route handler
  -> fileStore or OpenRouter
  -> JSON response
  -> page parses/updates store
  -> queueSave persists active project when applicable
```

Example: generate plan from brief.

```text
BriefReview.handleProceed
  -> createPlan(models.planningModel, clientBrief)
  -> POST /api/presentation-plan
  -> server/index.js builds plan prompt
  -> callLLM(OpenRouter)
  -> response.choices[0].message.content
  -> extractJSON(...)
  -> useAppStore.setPresentationPlan(plan)
  -> useAppStore.resetSlides(plan.slides.length)
  -> useAppStore.setStep('plan')
  -> navigate('/plan-review')
  -> queueSave debounced PUT /api/projects/:id
```

## Authentication Flow

### Registration

```text
LoginPage form submit in register mode
  -> registerApi(email, password)
  -> POST /api/auth/register
  -> server/routes/auth.js
      read users.json
      reject duplicate email
      bcrypt hash password
      create user id
      write users.json
      create server/data/projects/<userId>/index.json
      generate JWT
  -> LoginPage setAuth(user, token)
  -> useAuthStore persists localStorage pitchforge-auth-storage
  -> delayed handleMigration + loadAllProjects
```

### Login

```text
LoginPage form submit in login mode
  -> loginApi(email, password)
  -> POST /api/auth/login
  -> server/routes/auth.js
      read users.json
      find user by email
      bcrypt.compare(password, passwordHash)
      generate JWT
  -> setAuth(user, token)
  -> loadAllProjects()
```

### Session Restore

```text
useAuthStore rehydrates localStorage
  -> AppInner sees isAuthenticated
  -> getMe()
  -> GET /api/auth/me with Authorization interceptor
  -> verifyToken middleware
  -> users.json lookup
  -> setAuth(user, existingToken)
  -> loadAllProjects()
  -> if failure: logout()
```

## Project Persistence Flow

### Create Project

```text
Dashboard.handleCreate or Navbar.handleNewPresentation
  -> useAppStore.createProject(name)
      newProject() creates client UUID and initial shape
      set activeProject and derived state
      createProjectOnServer(project)
  -> POST /api/projects
  -> verifyToken
  -> server/routes/projects.js writes full project JSON
  -> update user index.json
  -> loadAllProjects refreshes dashboard list
  -> navigate('/chat')
```

### Auto-Save

```text
Any active project mutation
  -> useAppStore action updates derived field and activeProject
  -> queueSave()
  -> clear previous timer
  -> wait 1500ms
  -> saveProjectOnServer(activeProject.id, activeProject)
  -> PUT /api/projects/:id
  -> verifyToken
  -> ID mismatch check
  -> updatedAt = Date.now()
  -> write full project file
  -> update index entry
```

### Load Project

```text
Dashboard.handleOpen(projectIndexEntry)
  -> useAppStore.loadProject(project.id)
  -> GET /api/projects/:id
  -> verifyToken
  -> read full project JSON
  -> set activeProject and derived state
  -> navigate(routeMap[project.currentStep])
```

## Presentation Creation Flow

```text
Dashboard/New
  -> /chat
  -> ClientChat interview
  -> ClientChat.handleFinalize extracts brief
  -> /brief-review
  -> BriefReview edits and creates plan
  -> /plan-review
  -> PlanReview edits slide plan and resets queue
  -> /generate
  -> Generation.runQueue generates/reviews/fixes slides
  -> /preview
  -> Preview displays/edit/export slides
```

## AI Processing Flow

### Chat Interview

```text
ClientChat.handleSend
  -> add user message to store
  -> build frontend system/user messages
  -> callLLM(models.briefModel, messages)
  -> POST /api/llm
  -> server/index.js callLLM
  -> OpenRouter chat completions
  -> response.choices[0].message.content
  -> add assistant message to store
```

### Brief Extraction

```text
ClientChat.handleFinalize
  -> historyText from chatHistory
  -> extractBrief(models.briefModel, historyText)
  -> POST /api/client-brief
  -> server prompt asks for raw JSON brief
  -> OpenRouter response
  -> extractJSON(response.choices[0].message.content)
  -> setClientBrief(brief)
  -> if projectTitle, setProjectName(projectTitle)
  -> setStep('brief')
  -> navigate('/brief-review')
```

### Plan Generation

```text
BriefReview.handleProceed
  -> createPlan(models.planningModel, clientBrief)
  -> POST /api/presentation-plan
  -> server prompt asks for title/theme/style/slides JSON
  -> extractJSON(response content)
  -> setPresentationPlan(plan)
  -> resetSlides(plan.slides.length)
  -> setStep('plan')
  -> navigate('/plan-review')
```

### Slide Generation Queue

```text
Generation.runQueue
  -> set isQueueRunning
  -> for each slide number in current store state
      skip approved slides
      updateSlide(status='generating')
      collect previous approved summaries/code
      generateSlide(models.slideCodeModel, plan, slideNum, prevSummary, previousSlideCode)
      POST /api/generate-slide
      server prompt applies SANDBOX_RULES and style directives
      extractJSON(response content)
      updateSlide(code, slideTitle, status='reviewing' or 'approved')
      if enableReviewFix:
        reviewSlide(models.reviewModel, code, planSlide)
        POST /api/review-slide
        extractJSON(review)
        if status needs_fix:
          updateSlide(status='fixing', issues)
          fixSlide(models.fixerModel, code, issues, suggestions)
          POST /api/fix-slide
          extractJSON(fix)
          updateSlide(code=fixedCode, status='approved')
        else updateSlide(status='approved')
  -> on failure: updateSlide(status='failed'), stop queue
  -> on success: setStep('preview'), navigate('/preview')
```

## State Flow

```text
Component event
  -> useAppStore action
  -> set() updates derived state and activeProject
  -> React components subscribed to selected state re-render
  -> queueSave persists activeProject after debounce
  -> backend updates project JSON and index metadata
```

Key coupling:

- `activeProject` and derived fields must be updated together.
- `currentStep` drives route access, Sidebar, StepIndicator, and Dashboard badges.
- `slides[].status` drives Generation progress, Sidebar queue, Dashboard progress, and Preview status icons.

## Preview And Editing Flow

```text
Preview selects currentSlide
  -> LivePreview receives currentSlide.code
  -> LivePreview builds iframe srcDoc with Tailwind CDN and body contenteditable
  -> user edits rendered slide inside iframe
  -> iframe postMessage({ type: 'PITCHFORGE_UPDATE', html })
  -> LivePreview onChange(html)
  -> Preview.handleCodeChange
  -> useAppStore.updateSlide(slideNumber, { code: html })
  -> queueSave persists changed HTML
```

Code editor path:

```text
Preview viewMode='code'
  -> Monaco Editor value currentSlide.code
  -> onChange
  -> updateSlide(...code)
  -> queueSave
```

## PDF Export Flow

```text
Preview.handleExport
  -> dynamic import jspdf and html2canvas
  -> create jsPDF landscape 16:9
  -> for each slide with code:
      create hidden iframe 1280x720
      sandbox allow-scripts allow-same-origin
      srcdoc includes Tailwind CDN, font, animation-freezing CSS, slide HTML
      wait for iframe load, Tailwind readiness attempts, extra font/render delay
      query all elements to force opacity and gradient text fallbacks
      html2canvas(iframe.body, scale=2, 1280x720)
      add PNG image to PDF page
      remove iframe
  -> save <projectName>_Presentation.pdf
```

## Theme Flow

```text
Navbar cycleTheme or Settings theme button
  -> useThemeStore.setTheme(theme)
  -> persisted localStorage pitchforge-theme
  -> ThemeProvider useEffect
  -> resolve system light/dark if needed
  -> document.documentElement classes: remove light/dark, add activeTheme, ensure .light only for light
  -> update color-scheme meta
  -> CSS variables in src/index.css change semantic utility outputs
```

## Notification Flow

```text
Page/component calls useToast().success/error/info/warning
  -> ToastProvider.addToast creates id and timer
  -> Toast container renders motion toast
  -> timeout or close removes toast
```

There is no backend notification system, websocket, or push notification flow.

## File Upload Flow

No file upload flow currently exists.

- No upload UI.
- No multer/busboy middleware.
- No upload route.
- No file attachment model.

If adding upload, define validation, storage directory, size limits, MIME checks, and auth before wiring UI.

## Payment Flow

No payment flow currently exists.

- No billing provider.
- No checkout route.
- No subscription model.
- No payment-gating logic for LLM calls.

## Queue Flow

The only queue is frontend sequential execution in `Generation.tsx`.

- No server-side queue.
- No background worker.
- No persisted job state separate from `slides[].status`.
- Cancelling sets a ref and stops after the current awaited API call finishes.

If moving queue server-side, add job model/storage, polling or websocket updates, retry semantics, and idempotency.

## Websocket Flow

No websocket flow currently exists.

## Database Flow

No database flow currently exists.

- JSON files are the persistence layer.
- `mongoose` is installed but unused.
- There are no models, migrations, indexes, or connection setup.
