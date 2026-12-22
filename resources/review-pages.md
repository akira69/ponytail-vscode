Read every page of each list. If a request fails or returns GraphQL errors,
stop and report the incomplete review. Never declare it clean on partial data.

```bash
gh api --paginate 'repos/{owner}/{repo}/pulls/<n>/reviews?per_page=100'
gh api --paginate 'repos/{owner}/{repo}/issues/<n>/comments?per_page=100'
gh api graphql --paginate -F owner='{owner}' -F repo='{repo}' -F pr=<n> -f query='
query($owner:String!,$repo:String!,$pr:Int!,$endCursor:String){
  repository(owner:$owner,name:$repo){pullRequest(number:$pr){
    reviewThreads(first:100,after:$endCursor){
      pageInfo{hasNextPage endCursor}
      nodes{id isResolved isOutdated path line
        comments(first:50){pageInfo{hasNextPage} nodes{author{login} body url}}}
    }
  }}
}'
```

For each thread with `comments.pageInfo.hasNextPage`, replace its partial
comment list with all pages from this query.

```bash
gh api graphql --paginate -f id='<thread id>' -f query='
query($id:ID!,$endCursor:String){
  node(id:$id){... on PullRequestReviewThread{
    comments(first:100,after:$endCursor){
      pageInfo{hasNextPage endCursor}
      nodes{author{login} body url}
    }
  }}
}'
```
