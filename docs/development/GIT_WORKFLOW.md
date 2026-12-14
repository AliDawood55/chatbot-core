# Git workflow

Use `main` as the integration branch. Start scoped feature branches from current `main`, open pull requests, and require reviews and applicable CI checks when GitHub protections are configured. Use Conventional Commits and Semantic Versioning. Tag reviewed release commits and record changes in the changelog. Preserve existing history and avoid force pushes.

The GitHub repository must be private. When GitHub CLI is installed, publish the verified foundation from a clone with no configured origin using the following commands. [GitHub repository creation guide](https://docs.github.com/en/repositories/creating-and-managing-repositories/creating-a-new-repository)

```powershell
gh auth login
gh repo create chatbot-core --private --source=. --remote=origin
$visibility = gh repo view --json visibility --jq '.visibility'
if ($LASTEXITCODE -ne 0 -or $visibility -ne 'PRIVATE') { throw 'Private repository could not be verified' }
git push -u origin main
```
