'use strict';

function publicProject(project) {
  return {
    slug: project.slug,
    name: project.name,
    summary: project.summary,
    description: project.description || null,
    technologies: project.technologies || [],
    repoUrl: project.repoUrl || null,
    liveUrl: project.liveUrl || null,
    startedOn: project.startedOn || null,
    completedOn: project.completedOn || null,
    status: project.status,
    role: project.role || null,
  };
}

module.exports = { publicProject };
