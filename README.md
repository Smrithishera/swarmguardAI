# 🛡️ SwarmGuard AI
### *Decentralized Security Intelligence Powered by Gemini 1.5 & Google Cloud*

<img width="1193" height="426" alt="image" src="https://github.com/user-attachments/assets/1d11082c-6805-4f3e-b7ce-d2cfa3d91da1" />


**Live Demo:** [https://swarmguardai-24674558371.asia-south1.run.app](https://swarmguardai-24674558371.asia-south1.run.app)

---

## 📖 The Project Story

### **The Inspiration**
Traditional security systems are often reactive and siloed—a camera records a theft, but it doesn't understand the context or coordinate with other sensors. I was inspired by **Nature’s Swarm Intelligence** (like ant colonies or beehives), where simple individual agents work together to solve complex problems. I wanted to see if I could use **Gemini 1.5 Flash** to act as the "brain" for a decentralized swarm of security agents that could communicate, hand off tracking, and interpret human intent in real-time.

### **How I Built It**
The project is built entirely on the **Google Cloud** ecosystem to ensure scalability and enterprise-grade AI:
* **The Brain:** Developed using **Gemini 1.5 Flash via the Vertex AI SDK** for multimodal reasoning.
* **The Backend:** Hosted on **Google Cloud Run**, providing a serverless, auto-scaling environment.
* **Deployment:** Integrated **Cloud Build** for a robust CI/CD pipeline directly from this GitHub repository.
* **Environment:** Developed and debugged using **Cloud Shell**, ensuring perfect alignment with GCP infrastructure.

### **What I Learned**
Building SwarmGuard AI taught me the massive difference between **Generative AI** and **Agentic AI**. I learned that a model shouldn't just describe a scene ("I see a person"); it should be prompted to make a decision ("This person is in a restricted area after hours; alert the swarm"). I also gained deep experience in **Cloud Architecture**, learning how to handle containerized Node.js environments and manage service permissions for Vertex AI.

### **Challenges Faced**
The biggest hurdle was the transition from a local prototype to a production cloud environment. I initially faced `node:internal/modules/cjs/loader` errors due to pathing issues in the container. I solved this by restructuring the app for **Cloud Build** and ensuring the server listened correctly on the `$PORT` environment variable required by Cloud Run.

---

## 🛠️ Technical Stack
* **AI Model:** Gemini 1.5 Flash (Vertex AI)
* **Hosting:** Google Cloud Run (Region: `asia-south1`)
* **Runtime:** Node.js / Express
* **CI/CD:** Google Cloud Build

## 🚀 Future Roadmap
- [ ] **Real-time Mapping:** Integrating Firestore for swarm coordinate persistence.
- [ ] **Edge Integration:** Deploying Gemini Nano for local pre-processing on drones.
- [ ] **Expanded Multimodal:** Adding audio analysis for sound-based threat detection (e.g., breaking glass).

---

### 📄 License
Distributed under the MIT License.

**Developed for the 2026 Gemini Challenge.**
